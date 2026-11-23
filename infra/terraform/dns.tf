data "aws_route53_zone" "this" {
  count = var.dns_cutover ? 1 : 0
  name  = var.zone_name
}

resource "aws_route53_record" "app" {
  count           = var.dns_cutover ? 1 : 0
  zone_id         = data.aws_route53_zone.this[0].zone_id
  name            = var.domain_name
  type            = "A"
  ttl             = var.dns_ttl
  records         = [aws_eip.this.public_ip]
  allow_overwrite = true
}
