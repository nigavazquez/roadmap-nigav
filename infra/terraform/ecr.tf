# Registro privado de la imagen en ECR (la instancia lo pullea con su rol IAM,
# sin PAT ni tokens guardados). CI empuja vía OIDC.

resource "aws_ecr_repository" "app" {
  name                 = "roadmap-it"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Mantener solo las ultimas 10 imagenes"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}

# Permisos de PULL para el rol de la instancia.
data "aws_iam_policy_document" "instance_ecr" {
  statement {
    sid       = "EcrAuth"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
  statement {
    sid = "EcrPull"
    actions = [
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
      "ecr:BatchCheckLayerAvailability",
    ]
    resources = [aws_ecr_repository.app.arn]
  }
}

resource "aws_iam_role_policy" "instance_ecr" {
  name   = "roadmap-it-ecr-pull"
  role   = aws_iam_role.this.id
  policy = data.aws_iam_policy_document.instance_ecr.json
}

output "ecr_repo_url" {
  value = aws_ecr_repository.app.repository_url
}
