#!/bin/sh
set -eu

base="${BASE_URL:-http://127.0.0.1:8080}"
ready=false
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "$base/health" >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
if [ "$ready" != true ]; then echo "API did not become ready" >&2; exit 1; fi
auth="$(curl -fsS -X POST "$base/v1/auth/dev" -H 'content-type: application/json' -d '{"openId":"smoke-test","nickname":"接口测试"}')"
token="$(printf '%s' "$auth" | jq -er '.token')"
header="Authorization: Bearer $token"
sample_image="${SAMPLE_IMAGE:-../new_version/1764C428-6F84-4F9B-B4C4-E17577327F17.PNG}"
if [ -f "$sample_image" ]; then
  media="$(curl -fsS -X POST "$base/v1/media" -H "$header" -F "file=@$sample_image")"
  media_url="$(printf '%s' "$media" | jq -er '.url')"
  curl -fsS "$base$media_url" >/dev/null
fi

route="$(curl -fsS -X POST "$base/v1/routes" -H "$header" -H 'content-type: application/json' -d '{
  "title":"自动化冒烟路线","description":"端到端测试","gameplay":2,"visibility":"private",
  "city":"长沙市","placeName":"测试公园","center":{"latitude":28.2,"longitude":113.0},
  "agreementAccepted":true,
  "points":[
    {"id":"p1","order":1,"name":"点位1","clue":"测试","location":{"latitude":28.2,"longitude":113.0},"rewardType":"fragment","itemId":"car_fragment","itemName":"汽车碎片","fragmentQty":1},
    {"id":"p2","order":2,"name":"点位2","clue":"测试","location":{"latitude":28.2,"longitude":113.0},"rewardType":"fragment","itemId":"car_fragment","itemName":"汽车碎片","fragmentQty":1},
    {"id":"p3","order":3,"name":"点位3","clue":"测试","location":{"latitude":28.2,"longitude":113.0},"rewardType":"fragment","itemId":"car_fragment","itemName":"汽车碎片","fragmentQty":1}
  ],
  "synthesisRules":[{"fragmentItemId":"car_fragment","targetItemId":"car","targetItemName":"小汽车","required":3}]
}')"
route_id="$(printf '%s' "$route" | jq -er '.id')"
share_code="$(printf '%s' "$route" | jq -er '.shareCode')"

guest="$(curl -fsS -X POST "$base/v1/auth/guest" -H 'content-type: application/json' -d '{"deviceId":"smoke-test-guest-device-0001"}')"
guest_token="$(printf '%s' "$guest" | jq -er '.token')"
curl -fsS "$base/v1/share/$share_code" | jq -e --arg id "$route_id" '.id == $id' >/dev/null
curl -fsS -X POST "$base/v1/routes/$route_id/points/p1/check-ins" -H "Authorization: Bearer $guest_token" -H 'content-type: application/json' -d '{"latitude":28.2,"longitude":113.0,"accuracy":10}' | jq -e '.ok == true' >/dev/null
public_status="$(curl -sS -o /tmp/cbj-guest-public.json -w '%{http_code}' -X POST "$base/v1/routes" -H "Authorization: Bearer $guest_token" -H 'content-type: application/json' -d '{"title":"游客公开路线","gameplay":1,"visibility":"public","agreementAccepted":true,"center":{"latitude":28.2,"longitude":113.0},"points":[{"id":"p1","order":1,"location":{"latitude":28.2,"longitude":113.0},"rewardType":"physical"}]}')"
test "$public_status" = "422"
jq -e '.error.code == "public_routes_disabled"' /tmp/cbj-guest-public.json >/dev/null
private_status="$(curl -sS -o /tmp/cbj-guest-private.json -w '%{http_code}' -X POST "$base/v1/routes" -H "Authorization: Bearer $guest_token" -H 'content-type: application/json' -d '{"title":"游客私密路线","gameplay":1,"visibility":"private","agreementAccepted":true,"center":{"latitude":28.2,"longitude":113.0},"points":[{"id":"p1","order":1,"location":{"latitude":28.2,"longitude":113.0},"rewardType":"physical"}]}')"
test "$private_status" = "401"
jq -e '.error.code == "login_required"' /tmp/cbj-guest-private.json >/dev/null

curl -fsS "$base/v1/share/$share_code" | jq -e --arg id "$route_id" '.id == $id' >/dev/null
for point in p1 p2 p3; do
  curl -fsS -X POST "$base/v1/routes/$route_id/points/$point/check-ins" -H "$header" -H 'content-type: application/json' -d '{"latitude":28.2,"longitude":113.0,"accuracy":10}' | jq -e '.ok == true' >/dev/null
done
curl -fsS -X POST "$base/v1/me/inventory/synthesize" -H "$header" -H 'content-type: application/json' -d "{\"routeId\":\"$route_id\",\"targetItemId\":\"car\"}" | jq -e '.itemId == "car" and .quantity >= 1' >/dev/null
curl -fsS -X PUT "$base/v1/routes/$route_id/favorite" -H "$header" | jq -e '.favorited == true' >/dev/null
curl -fsS -X PUT "$base/v1/me/world" -H "$header" -H 'content-type: application/json' -d '{"background":"city","items":[{"itemId":"car","x":120,"y":300,"scale":1,"rotation":0,"zIndex":1}]}' | jq -e '.items[0].itemId == "car"' >/dev/null
curl -fsS -X POST "$base/v1/routes/$route_id/poster" -H "$header" -H 'content-type: application/json' -d '{"imageUrl":"https://example.com/poster.png"}' | jq -e '.poster.imageUrl == "https://example.com/poster.png"' >/dev/null
curl -fsS "$base/v1/me/posters" -H "$header" | jq -e '.total >= 1' >/dev/null

printf 'smoke test passed: route=%s shareCode=%s\n' "$route_id" "$share_code"
