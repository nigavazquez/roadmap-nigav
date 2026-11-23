terraform {
  required_version = ">= 1.10"
  backend "s3" {
    bucket       = "CHANGE-ME-tfstate"
    key          = "roadmap-it/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
