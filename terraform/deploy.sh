#!/bin/bash
# ============================================
# mov 口コミ分析 AI — AWS 部署脚本
# ============================================
# 前置条件: AWS CLI 已配置, Terraform 已安装

set -e

APP_NAME="mov-kuchikomi-ai"
AWS_REGION="ap-northeast-1"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

echo "============================================"
echo "  mov 口コミ分析 AI — AWS 部署"
echo "  区域: ${AWS_REGION}"
echo "  账户: ${ACCOUNT_ID}"
echo "============================================"

# Step 1: 创建 S3 bucket 存储 Terraform state
echo ""
echo "[Step 1] 创建 S3 state bucket..."
aws s3 mb "s3://${APP_NAME}-tfstate" --region ${AWS_REGION} 2>/dev/null || echo "  Bucket 已存在"

# Step 2: 登录 ECR
echo ""
echo "[Step 2] 登录 ECR..."
aws ecr get-login-password --region ${AWS_REGION} | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

# Step 3: 构建并推送 Docker 镜像
echo ""
echo "[Step 3] 构建 Docker 镜像..."
ECR_REPO="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${APP_NAME}"
IMAGE_TAG="latest"

docker build -f Dockerfile.prod -t "${APP_NAME}:${IMAGE_TAG}" .
docker tag "${APP_NAME}:${IMAGE_TAG}" "${ECR_REPO}:${IMAGE_TAG}"

echo "推送镜像到 ECR..."
docker push "${ECR_REPO}:${IMAGE_TAG}"

# Step 4: Terraform 初始化
echo ""
echo "[Step 4] Terraform 初始化..."
terraform init

# Step 5: 检查变量文件
if [ ! -f "terraform.tfvars" ]; then
    echo ""
    echo "❌ 缺少 terraform.tfvars 文件"
    echo "   请复制 terraform.tfvars.example 并填写:"
    echo "   cp terraform.tfvars.example terraform.tfvars"
    echo "   # 然后编辑 terraform.tfvars 填写 db_password 和 openrouter_api_key"
    exit 1
fi

# Step 6: 基础设施变更预览
echo ""
echo "[Step 5] 预览基础设施变更..."
terraform plan \
    -var="container_image=${ECR_REPO}:${IMAGE_TAG}" \
    -var-file="terraform.tfvars"

# Step 7: 确认部署
echo ""
read -p "确认部署? (y/n): " confirm
if [ "$confirm" != "y" ]; then
    echo "取消部署"
    exit 0
fi

# Step 8: 应用部署
echo ""
echo "[Step 6] 应用部署 (约 5-10 分钟)..."
terraform apply \
    -var="container_image=${ECR_REPO}:${IMAGE_TAG}" \
    -var-file="terraform.tfvars" \
    -auto-approve

# Step 9: 输出访问地址
echo ""
echo "============================================"
echo "  部署完成!"
echo "============================================"
echo ""
terraform output
echo ""
echo "等待 1-2 分钟后服务就绪，访问:"
echo "  http://$(terraform output -raw alb_dns_name)"
echo ""
