package store

import (
	"context"
	"errors"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

type User struct {
	ID        bson.ObjectID `bson:"_id,omitempty" json:"id"`
	OpenID    string        `bson:"openid" json:"-"`
	Nickname  string        `bson:"nickname" json:"nickname"`
	AvatarURL string        `bson:"avatar_url" json:"avatarUrl"`
	CreatedAt time.Time     `bson:"created_at" json:"createdAt"`
	UpdatedAt time.Time     `bson:"updated_at" json:"updatedAt"`
	IsGuest   bool          `bson:"is_guest" json:"isGuest"`
}

type GeoPoint struct {
	Latitude  float64 `bson:"latitude" json:"latitude"`
	Longitude float64 `bson:"longitude" json:"longitude"`
}

type RoutePoint struct {
	ID          string   `bson:"id" json:"id"`
	Order       int      `bson:"order" json:"order"`
	Name        string   `bson:"name" json:"name"`
	Clue        string   `bson:"clue" json:"clue"`
	PointType   string   `bson:"point_type,omitempty" json:"pointType,omitempty"` // checkin | physical
	ImageURLs   []string `bson:"image_urls,omitempty" json:"imageUrls,omitempty"`
	Location    GeoPoint `bson:"location" json:"location"`
	RewardType  string   `bson:"reward_type" json:"rewardType"`
	ItemID      string   `bson:"item_id,omitempty" json:"itemId,omitempty"`
	ItemName    string   `bson:"item_name,omitempty" json:"itemName,omitempty"`
	FragmentQty int      `bson:"fragment_qty,omitempty" json:"fragmentQty,omitempty"`
}

type SynthesisRule struct {
	FragmentItemID string `bson:"fragment_item_id" json:"fragmentItemId"`
	TargetItemID   string `bson:"target_item_id" json:"targetItemId"`
	TargetItemName string `bson:"target_item_name" json:"targetItemName"`
	Required       int    `bson:"required" json:"required"`
}

type Route struct {
	PublishKey        string          `bson:"publish_key,omitempty" json:"-"`
	ID                bson.ObjectID   `bson:"_id,omitempty" json:"id"`
	CreatorID         bson.ObjectID   `bson:"creator_id" json:"creatorId"`
	ShareCode         string          `bson:"share_code" json:"shareCode"`
	Title             string          `bson:"title" json:"title"`
	Description       string          `bson:"description,omitempty" json:"description,omitempty"`
	RewardText        string          `bson:"reward_text,omitempty" json:"rewardText,omitempty"`
	Gameplay          int             `bson:"gameplay" json:"gameplay"`
	Visibility        string          `bson:"visibility" json:"visibility"`
	Mode              string          `bson:"mode,omitempty" json:"mode,omitempty"` // sequential 顺序闯关 | random 大众寻宝
	Status            string          `bson:"status" json:"status"`
	City              string          `bson:"city" json:"city"`
	PlaceName         string          `bson:"place_name" json:"placeName"`
	Center            GeoPoint        `bson:"center" json:"center"`
	CoverURL          string          `bson:"cover_url,omitempty" json:"coverUrl,omitempty"`
	Tags              []string        `bson:"tags,omitempty" json:"tags,omitempty"`
	AgreementAccepted bool            `bson:"agreement_accepted" json:"agreementAccepted"`
	Points            []RoutePoint    `bson:"points" json:"points"`
	SynthesisRules    []SynthesisRule `bson:"synthesis_rules,omitempty" json:"synthesisRules,omitempty"`
	FavoriteCount     int             `bson:"favorite_count" json:"favoriteCount"`
	ParticipantCount  int             `bson:"participant_count" json:"participantCount"`
	CurrentHiderID    *bson.ObjectID  `bson:"current_hider_id,omitempty" json:"currentHiderId,omitempty"`
	CreatedAt         time.Time       `bson:"created_at" json:"createdAt"`
	UpdatedAt         time.Time       `bson:"updated_at" json:"updatedAt"`
}

type checkinAward struct {
	ItemID   string `bson:"item_id"`
	Name     string `bson:"name"`
	Kind     string `bson:"kind"`
	Quantity int    `bson:"quantity"`
}

var ErrDifferentPoint = errors.New("random route already completed at another point")

type Progress struct {
	Award          *checkinAward `bson:"random_award,omitempty" json:"-"`
	ID             bson.ObjectID `bson:"_id,omitempty" json:"id"`
	UserID         bson.ObjectID `bson:"user_id" json:"userId"`
	RouteID        bson.ObjectID `bson:"route_id" json:"routeId"`
	CompletedPoint []string      `bson:"completed_point_ids" json:"completedPointIds"`
	StartedAt      time.Time     `bson:"started_at" json:"startedAt"`
	UpdatedAt      time.Time     `bson:"updated_at" json:"updatedAt"`
	CompletedAt    *time.Time    `bson:"completed_at,omitempty" json:"completedAt,omitempty"`
}

type InventoryItem struct {
	ID        bson.ObjectID `bson:"_id,omitempty" json:"id"`
	UserID    bson.ObjectID `bson:"user_id" json:"-"`
	ItemID    string        `bson:"item_id" json:"itemId"`
	Name      string        `bson:"name" json:"name"`
	Kind      string        `bson:"kind" json:"kind"`
	Quantity  int           `bson:"quantity" json:"quantity"`
	UpdatedAt time.Time     `bson:"updated_at" json:"updatedAt"`
}

type Report struct {
	ID         bson.ObjectID `bson:"_id,omitempty" json:"id"`
	ReporterID bson.ObjectID `bson:"reporter_id" json:"reporterId"`
	RouteID    bson.ObjectID `bson:"route_id" json:"routeId"`
	Reason     string        `bson:"reason" json:"reason"`
	Detail     string        `bson:"detail,omitempty" json:"detail,omitempty"`
	Status     string        `bson:"status" json:"status"`
	CreatedAt  time.Time     `bson:"created_at" json:"createdAt"`
}

type WorldItem struct {
	ItemID   string  `bson:"item_id" json:"itemId"`
	X        float64 `bson:"x" json:"x"`
	Y        float64 `bson:"y" json:"y"`
	Scale    float64 `bson:"scale" json:"scale"`
	Rotation float64 `bson:"rotation" json:"rotation"`
	ZIndex   int     `bson:"z_index" json:"zIndex"`
}
type World struct {
	UserID     bson.ObjectID `bson:"user_id" json:"-"`
	Background string        `bson:"background" json:"background"`
	Items      []WorldItem   `bson:"items" json:"items"`
	UpdatedAt  time.Time     `bson:"updated_at" json:"updatedAt"`
}
type Poster struct {
	ID        bson.ObjectID `bson:"_id,omitempty" json:"id"`
	UserID    bson.ObjectID `bson:"user_id" json:"-"`
	RouteID   bson.ObjectID `bson:"route_id" json:"routeId"`
	ImageURL  string        `bson:"image_url" json:"imageUrl"`
	Template  string        `bson:"template" json:"template"`
	CreatedAt time.Time     `bson:"created_at" json:"createdAt"`
}

type RouteStats struct {
	Total          int64 `json:"total"`
	Published      int64 `json:"published"`
	Offline        int64 `json:"offline"`
	ReportsPending int64 `json:"reportsPending"`
	Users          int64 `json:"users"`
}

func (s *Store) MVPIndexes(ctx context.Context) error {
	db := s.database
	sets := []struct {
		c      *mongo.Collection
		models []mongo.IndexModel
	}{
		{db.Collection("users"), []mongo.IndexModel{{Keys: bson.D{{Key: "openid", Value: 1}}, Options: options.Index().SetUnique(true)}}},
		{db.Collection("routes"), []mongo.IndexModel{
			{Keys: bson.D{{Key: "share_code", Value: 1}}, Options: options.Index().SetUnique(true)},
			{Keys: bson.D{{Key: "creator_id", Value: 1}, {Key: "publish_key", Value: 1}}, Options: options.Index().SetUnique(true).SetPartialFilterExpression(bson.M{"publish_key": bson.M{"$exists": true}})},
			{Keys: bson.D{{Key: "visibility", Value: 1}, {Key: "status", Value: 1}, {Key: "created_at", Value: -1}}},
			{Keys: bson.D{{Key: "creator_id", Value: 1}, {Key: "created_at", Value: -1}}},
		}},
		{db.Collection("progress"), []mongo.IndexModel{{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "route_id", Value: 1}}, Options: options.Index().SetUnique(true)}}},
		{db.Collection("inventory"), []mongo.IndexModel{{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "item_id", Value: 1}, {Key: "kind", Value: 1}}, Options: options.Index().SetUnique(true)}}},
		{db.Collection("favorites"), []mongo.IndexModel{{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "route_id", Value: 1}}, Options: options.Index().SetUnique(true)}}},
		{db.Collection("reports"), []mongo.IndexModel{{Keys: bson.D{{Key: "route_id", Value: 1}, {Key: "created_at", Value: -1}}}}},
		{db.Collection("worlds"), []mongo.IndexModel{{Keys: bson.D{{Key: "user_id", Value: 1}}, Options: options.Index().SetUnique(true)}}},
		{db.Collection("posters"), []mongo.IndexModel{{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "created_at", Value: -1}}}}},
		{db.Collection("banners"), []mongo.IndexModel{{Keys: bson.D{{Key: "status", Value: 1}, {Key: "sort", Value: 1}, {Key: "created_at", Value: -1}}}}},
	}
	for _, set := range sets {
		if _, err := set.c.Indexes().CreateMany(ctx, set.models); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) db() *mongo.Database { return s.database }

func (s *Store) UpsertUser(ctx context.Context, openID, nickname, avatar string) (User, error) {
	now := time.Now().UTC()
	col := s.db().Collection("users")
	set := bson.M{"updated_at": now, "is_guest": false}
	if nickname != "" {
		set["nickname"] = nickname
	}
	if avatar != "" {
		set["avatar_url"] = avatar
	}
	err := col.FindOneAndUpdate(ctx, bson.M{"openid": openID}, bson.M{"$set": set, "$setOnInsert": bson.M{"openid": openID, "created_at": now}}, options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)).Decode(&User{})
	if err != nil && !errors.Is(err, mongo.ErrNoDocuments) {
		return User{}, err
	}
	var u User
	err = col.FindOne(ctx, bson.M{"openid": openID}).Decode(&u)
	return u, err
}

func (s *Store) UpsertGuest(ctx context.Context, deviceHash string) (User, error) {
	now := time.Now().UTC()
	openid := "guest:" + deviceHash
	col := s.db().Collection("users")
	_, err := col.UpdateOne(ctx, bson.M{"openid": openid}, bson.M{"$set": bson.M{"updated_at": now, "is_guest": true}, "$setOnInsert": bson.M{"openid": openid, "nickname": "游客", "created_at": now}}, options.UpdateOne().SetUpsert(true))
	if err != nil {
		return User{}, err
	}
	var u User
	err = col.FindOne(ctx, bson.M{"openid": openid}).Decode(&u)
	return u, err
}

func (s *Store) UserByID(ctx context.Context, id bson.ObjectID) (User, error) {
	var u User
	err := s.db().Collection("users").FindOne(ctx, bson.M{"_id": id}).Decode(&u)
	return u, mapNotFound(err)
}
func (s *Store) UpdateUser(ctx context.Context, id bson.ObjectID, nickname, avatar string) (User, error) {
	set := bson.M{"updated_at": time.Now().UTC()}
	if nickname != "" {
		set["nickname"] = nickname
	}
	if avatar != "" {
		set["avatar_url"] = avatar
	}
	var u User
	err := s.db().Collection("users").FindOneAndUpdate(ctx, bson.M{"_id": id}, bson.M{"$set": set}, options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&u)
	return u, mapNotFound(err)
}
func (s *Store) ListUsers(ctx context.Context, q string, page, size int) ([]User, int64, error) {
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 20
	}
	filter := bson.M{}
	if q != "" {
		filter["nickname"] = bson.M{"$regex": q, "$options": "i"}
	}
	c := s.db().Collection("users")
	total, err := c.CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, err
	}
	cur, err := c.Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}, {Key: "_id", Value: -1}}).SetSkip(int64((page-1)*size)).SetLimit(int64(size)))
	if err != nil {
		return nil, 0, err
	}
	var out []User
	err = cur.All(ctx, &out)
	return out, total, err
}
func (s *Store) UserAdminDetail(ctx context.Context, id bson.ObjectID) (map[string]any, error) {
	u, err := s.UserByID(ctx, id)
	if err != nil {
		return nil, err
	}
	created, err := s.db().Collection("routes").CountDocuments(ctx, bson.M{"creator_id": id})
	if err != nil {
		return nil, err
	}
	joined, err := s.db().Collection("progress").CountDocuments(ctx, bson.M{"user_id": id})
	if err != nil {
		return nil, err
	}
	inventory, err := s.db().Collection("inventory").CountDocuments(ctx, bson.M{"user_id": id, "quantity": bson.M{"$gt": 0}})
	if err != nil {
		return nil, err
	}
	posters, err := s.db().Collection("posters").CountDocuments(ctx, bson.M{"user_id": id})
	if err != nil {
		return nil, err
	}
	return map[string]any{"user": u, "createdRoutes": created, "participatedRoutes": joined, "inventoryKinds": inventory, "posters": posters}, nil
}

func (s *Store) CreateRoute(ctx context.Context, r Route) (Route, error) {
	r.ID = bson.NewObjectID()
	r.CreatedAt = time.Now().UTC()
	r.UpdatedAt = r.CreatedAt
	if r.Status == "" {
		r.Status = "published"
	}
	routes := s.db().Collection("routes")
	_, err := routes.InsertOne(ctx, r)
	if r.PublishKey != "" && mongo.IsDuplicateKeyError(err) {
		var existing Route
		lookupErr := routes.FindOne(ctx, bson.M{"creator_id": r.CreatorID, "publish_key": r.PublishKey}).Decode(&existing)
		if lookupErr == nil {
			return existing, nil
		}
		if !errors.Is(lookupErr, mongo.ErrNoDocuments) {
			return Route{}, lookupErr
		}
	}
	return r, err
}
func (s *Store) RouteByID(ctx context.Context, id bson.ObjectID) (Route, error) {
	var r Route
	err := s.db().Collection("routes").FindOne(ctx, bson.M{"_id": id}).Decode(&r)
	return r, mapNotFound(err)
}
func (s *Store) RouteByShareCode(ctx context.Context, code string) (Route, error) {
	var r Route
	err := s.db().Collection("routes").FindOne(ctx, bson.M{"share_code": code, "status": "published"}).Decode(&r)
	return r, mapNotFound(err)
}
func (s *Store) UpdateRoute(ctx context.Context, id, owner bson.ObjectID, set bson.M) (Route, error) {
	set["updated_at"] = time.Now().UTC()
	var r Route
	var update any = bson.M{"$set": set}
	if set["visibility"] != nil {
		fields := bson.M{}
		for key, value := range set {
			fields[key] = bson.M{"$literal": value}
		}
		fields["status"] = bson.M{"$cond": bson.A{
			bson.M{"$eq": bson.A{"$status", "offline"}}, "offline",
			bson.M{"$cond": bson.A{bson.M{"$or": bson.A{
				bson.M{"$eq": bson.A{"$visibility", "public"}},
				bson.M{"$eq": bson.A{fields["visibility"], "public"}},
				bson.M{"$eq": bson.A{"$status", "pending_review"}},
			}}, "pending_review", "$status"}},
		}}
		update = mongo.Pipeline{bson.D{{Key: "$set", Value: fields}}}
	}
	err := s.db().Collection("routes").FindOneAndUpdate(ctx, bson.M{"_id": id, "creator_id": owner}, update, options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&r)
	return r, mapNotFound(err)
}
func (s *Store) DeleteRoute(ctx context.Context, id, owner bson.ObjectID) error {
	res, err := s.db().Collection("routes").DeleteOne(ctx, bson.M{"_id": id, "creator_id": owner})
	if err == nil && res.DeletedCount == 0 {
		return ErrNotFound
	}
	if err == nil {
		filter := bson.M{"route_id": id}
		_, _ = s.db().Collection("progress").DeleteMany(ctx, filter)
		_, _ = s.db().Collection("favorites").DeleteMany(ctx, filter)
		_, _ = s.db().Collection("reports").DeleteMany(ctx, filter)
		_, _ = s.db().Collection("posters").DeleteMany(ctx, filter)
	}
	return err
}

func (s *Store) ListRoutes(ctx context.Context, filter bson.M, page, size int) ([]Route, int64, error) {
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 50 {
		size = 20
	}
	c := s.db().Collection("routes")
	total, err := c.CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, err
	}
	cur, err := c.Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}}).SetSkip(int64((page-1)*size)).SetLimit(int64(size)))
	if err != nil {
		return nil, 0, err
	}
	var out []Route
	err = cur.All(ctx, &out)
	return out, total, err
}

func (s *Store) Progress(ctx context.Context, user, route bson.ObjectID) (Progress, error) {
	var p Progress
	err := s.db().Collection("progress").FindOne(ctx, bson.M{"user_id": user, "route_id": route}).Decode(&p)
	return p, mapNotFound(err)
}
func (s *Store) JoinRoute(ctx context.Context, user, route bson.ObjectID) (Progress, error) {
	now := time.Now().UTC()
	c := s.db().Collection("progress")
	res, err := c.UpdateOne(ctx, bson.M{"user_id": user, "route_id": route}, bson.M{"$setOnInsert": bson.M{"started_at": now, "updated_at": now, "completed_point_ids": []string{}}}, options.UpdateOne().SetUpsert(true))
	if err != nil {
		return Progress{}, err
	}
	if res.UpsertedCount > 0 {
		_, _ = s.db().Collection("routes").UpdateOne(ctx, bson.M{"_id": route}, bson.M{"$inc": bson.M{"participant_count": 1}})
	}
	return s.Progress(ctx, user, route)
}
func (s *Store) Participants(ctx context.Context, route bson.ObjectID) ([]User, error) {
	cur, err := s.db().Collection("progress").Find(ctx, bson.M{"route_id": route}, options.Find().SetSort(bson.D{{Key: "started_at", Value: 1}}))
	if err != nil {
		return nil, err
	}
	var rows []Progress
	if err = cur.All(ctx, &rows); err != nil {
		return nil, err
	}
	out := make([]User, 0, len(rows))
	for _, row := range rows {
		u, e := s.UserByID(ctx, row.UserID)
		if e == nil {
			out = append(out, u)
		}
	}
	return out, nil
}
func (s *Store) RotateHider(ctx context.Context, route, actor, next bson.ObjectID) (Route, error) {
	filter := bson.M{"_id": route, "gameplay": 3, "$or": []bson.M{{"creator_id": actor}, {"current_hider_id": actor}}}
	var out Route
	err := s.db().Collection("routes").FindOneAndUpdate(ctx, filter, bson.M{"$set": bson.M{"current_hider_id": next, "updated_at": time.Now().UTC()}}, options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&out)
	return out, mapNotFound(err)
}
func (s *Store) ParticipatedRouteIDs(ctx context.Context, user bson.ObjectID) ([]bson.ObjectID, error) {
	cur, err := s.db().Collection("progress").Find(ctx, bson.M{"user_id": user}, options.Find().SetSort(bson.D{{Key: "updated_at", Value: -1}}))
	if err != nil {
		return nil, err
	}
	var rows []struct {
		RouteID bson.ObjectID `bson:"route_id"`
	}
	if err = cur.All(ctx, &rows); err != nil {
		return nil, err
	}
	out := make([]bson.ObjectID, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.RouteID)
	}
	return out, nil
}

// JoinRoute creates the progress row. Claim its single random point atomically.
func (s *Store) randomCheckIn(ctx context.Context, user bson.ObjectID, r Route, point RoutePoint) (Progress, bool, error) {
	now := time.Now().UTC()
	filter := bson.M{"user_id": user, "route_id": r.ID, "completed_point_ids.0": bson.M{"$exists": false}}
	fields := bson.M{"completed_point_ids": []string{point.ID}, "completed_at": now, "updated_at": now}
	if point.ItemID != "" && (point.RewardType == "item" || point.RewardType == "fragment") {
		fields["random_award"] = checkinAward{point.ItemID, point.ItemName, point.RewardType, max(point.FragmentQty, 1)}
	}
	var p Progress
	err := s.db().Collection("progress").FindOneAndUpdate(ctx, filter, bson.M{"$set": fields}, options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&p)
	if errors.Is(err, mongo.ErrNoDocuments) {
		p, err = s.Progress(ctx, user, r.ID)
		if err == nil && (len(p.CompletedPoint) == 0 || p.CompletedPoint[0] != point.ID) {
			return p, false, ErrDifferentPoint
		}
	}
	if err != nil {
		return p, false, err
	}
	err = s.SettleRandomAward(ctx, p)
	return p, err == nil, err
}

func (s *Store) SettleRandomAward(ctx context.Context, p Progress) error {
	if p.Award == nil {
		return nil
	}
	// The unique inventory row retains the receipt even after its quantity is spent.
	// A retry after either write can finish crediting the original reward.
	award := p.Award
	inventory := s.db().Collection("inventory")
	item := bson.M{"user_id": p.UserID, "item_id": award.ItemID, "kind": award.Kind}
	_, err := inventory.UpdateOne(ctx, item, bson.M{"$setOnInsert": bson.M{"quantity": 0, "name": award.Name}}, options.UpdateOne().SetUpsert(true))
	if err != nil {
		return err
	}
	item["random_receipts"] = bson.M{"$ne": p.ID}
	_, err = inventory.UpdateOne(ctx, item, bson.M{"$inc": bson.M{"quantity": award.Quantity}, "$addToSet": bson.M{"random_receipts": p.ID}, "$set": bson.M{"updated_at": time.Now().UTC()}})
	if err != nil {
		return err
	}
	_, err = s.db().Collection("progress").UpdateOne(ctx, bson.M{"_id": p.ID}, bson.M{"$unset": bson.M{"random_award": ""}})
	return err
}

func (s *Store) CheckIn(ctx context.Context, user bson.ObjectID, r Route, point RoutePoint) (Progress, bool, error) {
	if r.Mode == "random" {
		return s.randomCheckIn(ctx, user, r, point)
	}
	c := s.db().Collection("progress")
	now := time.Now().UTC()
	filter := bson.M{"user_id": user, "route_id": r.ID}
	update := bson.M{"$setOnInsert": bson.M{"started_at": now}, "$set": bson.M{"updated_at": now}, "$addToSet": bson.M{"completed_point_ids": point.ID}}
	var p Progress
	err := c.FindOneAndUpdate(ctx, filter, update, options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)).Decode(&p)
	if err != nil {
		return p, false, err
	}
	complete := len(p.CompletedPoint) >= len(r.Points)
	if complete && p.CompletedAt == nil {
		_, _ = c.UpdateOne(ctx, filter, bson.M{"$set": bson.M{"completed_at": now}})
		p.CompletedAt = &now
	}
	return p, complete, nil
}
func (s *Store) AddInventory(ctx context.Context, user bson.ObjectID, itemID, name, kind string, qty int) error {
	if itemID == "" || qty <= 0 {
		return nil
	}
	now := time.Now().UTC()
	_, err := s.db().Collection("inventory").UpdateOne(ctx, bson.M{"user_id": user, "item_id": itemID, "kind": kind}, bson.M{"$set": bson.M{"name": name, "updated_at": now}, "$inc": bson.M{"quantity": qty}}, options.UpdateOne().SetUpsert(true))
	return err
}
func (s *Store) Inventory(ctx context.Context, user bson.ObjectID) ([]InventoryItem, error) {
	cur, err := s.db().Collection("inventory").Find(ctx, bson.M{"user_id": user}, options.Find().SetSort(bson.D{{Key: "updated_at", Value: -1}}))
	if err != nil {
		return nil, err
	}
	var out []InventoryItem
	err = cur.All(ctx, &out)
	return out, err
}
func (s *Store) Synthesize(ctx context.Context, user bson.ObjectID, rule SynthesisRule) (InventoryItem, error) {
	c := s.db().Collection("inventory")
	var frag InventoryItem
	err := c.FindOne(ctx, bson.M{"user_id": user, "item_id": rule.FragmentItemID, "kind": "fragment", "quantity": bson.M{"$gte": rule.Required}}).Decode(&frag)
	if err != nil {
		return InventoryItem{}, mapNotFound(err)
	}
	res, err := c.UpdateOne(ctx, bson.M{"_id": frag.ID, "quantity": bson.M{"$gte": rule.Required}}, bson.M{"$inc": bson.M{"quantity": -rule.Required}})
	if err != nil {
		return InventoryItem{}, err
	}
	if res.ModifiedCount == 0 {
		return InventoryItem{}, ErrNotFound
	}
	_ = s.AddInventory(ctx, user, rule.TargetItemID, rule.TargetItemName, "item", 1)
	var out InventoryItem
	err = c.FindOne(ctx, bson.M{"user_id": user, "item_id": rule.TargetItemID, "kind": "item"}).Decode(&out)
	return out, err
}

func (s *Store) SetFavorite(ctx context.Context, user, route bson.ObjectID, on bool) error {
	c := s.db().Collection("favorites")
	rc := s.db().Collection("routes")
	f := bson.M{"user_id": user, "route_id": route}
	if on {
		res, err := c.UpdateOne(ctx, f, bson.M{"$setOnInsert": bson.M{"created_at": time.Now().UTC()}}, options.UpdateOne().SetUpsert(true))
		if err == nil && res.UpsertedCount > 0 {
			_, _ = rc.UpdateOne(ctx, bson.M{"_id": route}, bson.M{"$inc": bson.M{"favorite_count": 1}})
		}
		return err
	}
	res, err := c.DeleteOne(ctx, f)
	if err == nil && res.DeletedCount > 0 {
		_, _ = rc.UpdateOne(ctx, bson.M{"_id": route, "favorite_count": bson.M{"$gt": 0}}, bson.M{"$inc": bson.M{"favorite_count": -1}})
	}
	return err
}
func (s *Store) FavoriteRouteIDs(ctx context.Context, user bson.ObjectID) ([]bson.ObjectID, error) {
	cur, err := s.db().Collection("favorites").Find(ctx, bson.M{"user_id": user})
	if err != nil {
		return nil, err
	}
	var rows []struct {
		RouteID bson.ObjectID `bson:"route_id"`
	}
	if err = cur.All(ctx, &rows); err != nil {
		return nil, err
	}
	out := make([]bson.ObjectID, 0, len(rows))
	for _, r := range rows {
		out = append(out, r.RouteID)
	}
	return out, nil
}
func (s *Store) AddReport(ctx context.Context, r Report) (Report, error) {
	r.ID = bson.NewObjectID()
	r.CreatedAt = time.Now().UTC()
	r.Status = "pending"
	_, err := s.db().Collection("reports").InsertOne(ctx, r)
	return r, err
}

func (s *Store) Reports(ctx context.Context, status string, page, size int) ([]Report, int64, error) {
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 20
	}
	filter := bson.M{}
	if status != "" {
		filter["status"] = status
	}
	c := s.db().Collection("reports")
	total, err := c.CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, err
	}
	cur, err := c.Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}}).SetSkip(int64((page-1)*size)).SetLimit(int64(size)))
	if err != nil {
		return nil, 0, err
	}
	var out []Report
	err = cur.All(ctx, &out)
	return out, total, err
}

func (s *Store) ModerateRoute(ctx context.Context, id bson.ObjectID, status string, reviewedAt time.Time) (Route, error) {
	var r Route
	filter := bson.M{"_id": id}
	if status == "published" && !reviewedAt.IsZero() {
		filter["updated_at"] = reviewedAt
	}
	err := s.db().Collection("routes").FindOneAndUpdate(ctx, filter, bson.M{"$set": bson.M{"status": status, "updated_at": time.Now().UTC()}}, options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&r)
	return r, mapNotFound(err)
}

func (s *Store) ResolveReport(ctx context.Context, id bson.ObjectID, status string) error {
	res, err := s.db().Collection("reports").UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": bson.M{"status": status}})
	if err == nil && res.MatchedCount == 0 {
		return ErrNotFound
	}
	return err
}

func (s *Store) RouteStats(ctx context.Context) (RouteStats, error) {
	var out RouteStats
	var err error
	routes := s.db().Collection("routes")
	if out.Total, err = routes.CountDocuments(ctx, bson.M{}); err != nil {
		return out, err
	}
	if out.Published, err = routes.CountDocuments(ctx, bson.M{"status": "published"}); err != nil {
		return out, err
	}
	if out.Offline, err = routes.CountDocuments(ctx, bson.M{"status": "offline"}); err != nil {
		return out, err
	}
	if out.ReportsPending, err = s.db().Collection("reports").CountDocuments(ctx, bson.M{"status": "pending"}); err != nil {
		return out, err
	}
	out.Users, err = s.db().Collection("users").CountDocuments(ctx, bson.M{})
	return out, err
}

func (s *Store) World(ctx context.Context, user bson.ObjectID) (World, error) {
	var out World
	err := s.db().Collection("worlds").FindOne(ctx, bson.M{"user_id": user}).Decode(&out)
	return out, mapNotFound(err)
}
func (s *Store) SaveWorld(ctx context.Context, w World) (World, error) {
	w.UpdatedAt = time.Now().UTC()
	c := s.db().Collection("worlds")
	_, err := c.UpdateOne(ctx, bson.M{"user_id": w.UserID}, bson.M{"$set": w}, options.UpdateOne().SetUpsert(true))
	if err != nil {
		return World{}, err
	}
	var out World
	err = c.FindOne(ctx, bson.M{"user_id": w.UserID}).Decode(&out)
	return out, err
}
func (s *Store) AddPoster(ctx context.Context, p Poster) (Poster, error) {
	p.ID = bson.NewObjectID()
	p.CreatedAt = time.Now().UTC()
	_, err := s.db().Collection("posters").InsertOne(ctx, p)
	return p, err
}
func (s *Store) Posters(ctx context.Context, user bson.ObjectID, page, size int) ([]Poster, int64, error) {
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 50 {
		size = 20
	}
	f := bson.M{"user_id": user}
	c := s.db().Collection("posters")
	total, err := c.CountDocuments(ctx, f)
	if err != nil {
		return nil, 0, err
	}
	cur, err := c.Find(ctx, f, options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}}).SetSkip(int64((page-1)*size)).SetLimit(int64(size)))
	if err != nil {
		return nil, 0, err
	}
	var out []Poster
	err = cur.All(ctx, &out)
	return out, total, err
}

func mapNotFound(err error) error {
	if errors.Is(err, mongo.ErrNoDocuments) {
		return ErrNotFound
	}
	return err
}
