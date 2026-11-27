#!/bin/bash
# 全套验证：语法 → ESLint → 14 页冒烟 → 端到端回归
set -e
cd "$(dirname "$0")"
export PATH=/opt/homebrew/bin:$PATH
echo "== 1/4 JS 语法 =="
fail=0
for f in $(find ../miniprogram -name "*.js" -not -path "*/node_modules/*"); do
  node --check "$f" || { echo "✗ $f"; fail=1; }
done
[ $fail -eq 0 ] && echo "✓"
echo "== 2/4 ESLint (no-undef + unused) =="
[ -d node_modules/eslint ] || npm install --silent
node node_modules/eslint/bin/eslint.js --no-eslintrc --env es2021,browser \
  --global "wx,Page,App,getApp,require,module,exports,Component,Behavior,getCurrentPages" \
  --rule '{"no-undef":"error","no-unused-vars":["error",{"args":"none","varsIgnorePattern":"^_"}]}' \
  ../miniprogram/pages ../miniprogram/utils ../miniprogram/config
echo "✓"
echo "== 3/4 14 页 boot 冒烟 =="
node tests/boot_smoke.js
echo "== 4/4 端到端回归 =="
node tests/lcheck_test.js
node tests/random_test.js | tail -1
node tests/photo_test3.js | tail -1
node tests/photo_link_test.js | tail -1
node tests/city_test.js | tail -1
echo ""
echo "全部通过 ✓"
