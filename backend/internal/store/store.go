package store

import (
	"context"
	"errors"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

var ErrNotFound = errors.New("not found")

type LogEntry struct {
	At     time.Time `bson:"at" json:"at"`
	User   string    `bson:"user" json:"user"`
	Action string    `bson:"action" json:"action"`
	Code   string    `bson:"code,omitempty" json:"code,omitempty"`
	Detail string    `bson:"detail,omitempty" json:"detail,omitempty"`
	IP     string    `bson:"ip,omitempty" json:"ip,omitempty"`
}

type Store struct {
	client   *mongo.Client
	database *mongo.Database
	logs     *mongo.Collection
}

func Open(ctx context.Context, uri, dbName string) (*Store, error) {
	client, err := mongo.Connect(options.Client().ApplyURI(uri).SetConnectTimeout(8 * time.Second).SetServerSelectionTimeout(8 * time.Second).SetMaxPoolSize(20))
	if err != nil {
		return nil, err
	}
	if err = client.Ping(ctx, nil); err != nil {
		return nil, err
	}
	db := client.Database(dbName)
	return &Store{client: client, database: db, logs: db.Collection("admin_logs")}, nil
}
func (s *Store) Close(ctx context.Context) error { return s.client.Disconnect(ctx) }
func (s *Store) Ping(ctx context.Context) error  { return s.client.Ping(ctx, nil) }
func (s *Store) EnsureIndexes(ctx context.Context) error {
	_, err := s.logs.Indexes().CreateMany(ctx, []mongo.IndexModel{{Keys: bson.D{{Key: "at", Value: -1}}, Options: options.Index().SetName("by_at")}, {Keys: bson.D{{Key: "at", Value: 1}}, Options: options.Index().SetExpireAfterSeconds(90 * 24 * 3600).SetName("ttl_logs")}})
	if err != nil {
		return err
	}
	return s.MVPIndexes(ctx)
}
func (s *Store) Log(ctx context.Context, e LogEntry) {
	e.At = time.Now().UTC()
	_, _ = s.logs.InsertOne(ctx, e)
}
func (s *Store) Logs(ctx context.Context, limit int) ([]LogEntry, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	cur, err := s.logs.Find(ctx, bson.M{}, options.Find().SetSort(bson.D{{Key: "at", Value: -1}}).SetLimit(int64(limit)))
	if err != nil {
		return nil, err
	}
	var out []LogEntry
	err = cur.All(ctx, &out)
	return out, err
}
