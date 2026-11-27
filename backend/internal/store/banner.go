package store

import (
	"context"
	"errors"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

// Banner 首页轮播图。image_url 为 /media/xxx.png 或完整 http(s) 地址；
// link_type 为 none / route / page，route 时 link_value 存路线 ID，page 时存小程序页面路径。
type Banner struct {
	ID        bson.ObjectID `bson:"_id,omitempty" json:"id"`
	Title     string        `bson:"title,omitempty" json:"title,omitempty"`
	ImageURL  string        `bson:"image_url" json:"imageUrl"`
	LinkType  string        `bson:"link_type" json:"linkType"`
	LinkValue string        `bson:"link_value,omitempty" json:"linkValue,omitempty"`
	Sort      int           `bson:"sort" json:"sort"`
	Status    string        `bson:"status" json:"status"`
	CreatedAt time.Time     `bson:"created_at" json:"createdAt"`
	UpdatedAt time.Time     `bson:"updated_at" json:"updatedAt"`
}

func (s *Store) banners() *mongo.Collection { return s.db().Collection("banners") }

// ListBanners 后台列表：排序值升序，同序按创建时间倒序。
func (s *Store) ListBanners(ctx context.Context) ([]Banner, error) {
	cur, err := s.banners().Find(ctx, bson.M{}, options.Find().SetSort(bson.D{{Key: "sort", Value: 1}, {Key: "created_at", Value: -1}}))
	if err != nil {
		return nil, err
	}
	out := make([]Banner, 0)
	if err = cur.All(ctx, &out); err != nil {
		return nil, err
	}
	return out, nil
}

// PublicBanners 小程序端：只返回已上架，最多 limit 条。
func (s *Store) PublicBanners(ctx context.Context, limit int) ([]Banner, error) {
	cur, err := s.banners().Find(ctx, bson.M{"status": "published"},
		options.Find().
			SetSort(bson.D{{Key: "sort", Value: 1}, {Key: "created_at", Value: -1}}).
			SetLimit(int64(limit)))
	if err != nil {
		return nil, err
	}
	out := make([]Banner, 0)
	if err = cur.All(ctx, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *Store) BannerByID(ctx context.Context, id bson.ObjectID) (Banner, error) {
	var b Banner
	err := s.banners().FindOne(ctx, bson.M{"_id": id}).Decode(&b)
	return b, mapNotFound(err)
}

// NextBannerSort 新增时没指定排序，就排到当前最后。
func (s *Store) NextBannerSort(ctx context.Context) (int, error) {
	var last struct {
		Sort int `bson:"sort"`
	}
	err := s.banners().FindOne(ctx, bson.M{}, options.FindOne().SetSort(bson.D{{Key: "sort", Value: -1}})).Decode(&last)
	if errors.Is(err, mongo.ErrNoDocuments) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return last.Sort + 1, nil
}

func (s *Store) CreateBanner(ctx context.Context, b Banner) (Banner, error) {
	b.ID = bson.NewObjectID()
	b.CreatedAt = time.Now().UTC()
	b.UpdatedAt = b.CreatedAt
	if b.Status == "" {
		b.Status = "published"
	}
	if b.LinkType == "" {
		b.LinkType = "none"
	}
	_, err := s.banners().InsertOne(ctx, b)
	return b, err
}

func (s *Store) UpdateBanner(ctx context.Context, id bson.ObjectID, set bson.M) (Banner, error) {
	set["updated_at"] = time.Now().UTC()
	var b Banner
	err := s.banners().FindOneAndUpdate(ctx, bson.M{"_id": id}, bson.M{"$set": set},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&b)
	return b, mapNotFound(err)
}

func (s *Store) DeleteBanner(ctx context.Context, id bson.ObjectID) error {
	res, err := s.banners().DeleteOne(ctx, bson.M{"_id": id})
	if err == nil && res.DeletedCount == 0 {
		return ErrNotFound
	}
	return err
}

// ReorderBanners 按传入顺序重写 sort，一次 BulkWrite 完成。
func (s *Store) ReorderBanners(ctx context.Context, ids []bson.ObjectID) error {
	if len(ids) == 0 {
		return nil
	}
	now := time.Now().UTC()
	models := make([]mongo.WriteModel, 0, len(ids))
	for i, id := range ids {
		models = append(models, mongo.NewUpdateOneModel().
			SetFilter(bson.M{"_id": id}).
			SetUpdate(bson.M{"$set": bson.M{"sort": i, "updated_at": now}}))
	}
	_, err := s.banners().BulkWrite(ctx, models)
	return err
}
