package config

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"os"
	"strconv"
	"time"
)

// Config 全部来自环境变量，见 .env.example。
type Config struct {
	Port      string
	MongoURI  string
	MongoDB   string
	AdminUser string
	// AdminHash 优先；没配就由 AdminPass 在启动时现算 bcrypt
	AdminHash    string
	AdminPass    string
	SessionKey   []byte
	CookieSecure bool
	TrustProxy   bool
	MaxPayload   int64
	LoginRPM     int
	APIReadRPM   int
	APIWriteRPM  int
	AuthRPM      int
	Version      string
	WeChatAppID  string
	WeChatSecret string
	WeChatEnv    string
	AuthTTL      time.Duration
	DevLogin     bool
	MediaDir     string
}

func Load() Config {
	c := Config{
		Port:         env("PORT", "8080"),
		MongoURI:     env("MONGO_URI", "mongodb://mongo:27017"),
		MongoDB:      env("MONGO_DB", "cangbaojia"),
		AdminUser:    env("ADMIN_USER", "admin"),
		AdminHash:    env("ADMIN_PASSWORD_HASH", ""),
		AdminPass:    env("ADMIN_PASSWORD", ""),
		CookieSecure: envBool("COOKIE_SECURE", false),
		TrustProxy:   envBool("TRUST_PROXY", true),
		MaxPayload:   int64(envInt("MAX_PAYLOAD_BYTES", 32768)),
		LoginRPM:     envInt("LOGIN_RPM", 8),
		APIReadRPM:   envInt("API_READ_RPM", 180),
		APIWriteRPM:  envInt("API_WRITE_RPM", 60),
		AuthRPM:      envInt("AUTH_RPM", 20),
		Version:      env("APP_VERSION", "1.0.0"),
		WeChatAppID:  env("WECHAT_APP_ID", ""),
		WeChatSecret: env("WECHAT_APP_SECRET", ""),
		WeChatEnv:    env("WECHAT_ENV_VERSION", "release"),
		AuthTTL:      time.Duration(envInt("AUTH_TTL_DAYS", 30)) * 24 * time.Hour,
		DevLogin:     envBool("ENABLE_DEV_LOGIN", false),
		MediaDir:     env("MEDIA_DIR", "/data/media"),
	}

	secret := env("SESSION_SECRET", "")
	if secret == "" {
		buf := make([]byte, 32)
		_, _ = rand.Read(buf)
		secret = hex.EncodeToString(buf)
		log.Println("[warn] SESSION_SECRET 未设置，已生成临时密钥（重启后后台会掉登录）")
	}
	c.SessionKey = []byte(secret)

	if c.AdminHash == "" && c.AdminPass == "" {
		log.Println("[warn] 没有配置后台密码（ADMIN_PASSWORD 或 ADMIN_PASSWORD_HASH），后台登录将不可用")
	}
	return c
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func envInt(k string, def int) int {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func envBool(k string, def bool) bool {
	if v := os.Getenv(k); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return def
}
