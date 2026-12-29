package utils

import (
	"context"
	"fmt"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"go.uber.org/zap"
)

var (
	S3Client *s3.Client
	s3Bucket string
)

func InitS3Client(cfg *config.Config) error {
	logger.Info("Initializing S3 client",
		zap.String("endpoint", cfg.S3Endpoint),
		zap.String("region", cfg.S3Region))

	customResolver := aws.EndpointResolverWithOptionsFunc(func(service, region string, options ...interface{}) (aws.Endpoint, error) {
		return aws.Endpoint{
			URL: cfg.S3Endpoint,
		}, nil
	})

	awsCfg, err := awsconfig.LoadDefaultConfig(context.TODO(),
		awsconfig.WithRegion(cfg.S3Region),
		awsconfig.WithEndpointResolverWithOptions(customResolver),
		awsconfig.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(
			cfg.S3AccessKey,
			cfg.S3SecretKey,
			"",
		)),
	)
	if err != nil {
		logger.Error("Failed to load AWS SDK config", zap.Error(err))
		return fmt.Errorf("unable to load SDK config: %v", err)
	}

	S3Client = s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.UsePathStyle = cfg.S3ForcePathStyle
	})
	s3Bucket = cfg.S3Bucket
	logger.Info("S3 client initialized successfully",
		zap.String("bucket", s3Bucket),
		zap.Bool("force_path_style", cfg.S3ForcePathStyle))
	return nil
}
