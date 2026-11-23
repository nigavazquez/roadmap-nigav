variable "domain_name" {
  type    = string
  default = "roadmap.example.com"
}

variable "zone_name" {
  type    = string
  default = "example.com"
}

variable "ssh_public_key" {
  type        = string
  description = "Clave pública SSH para el acceso a la instancia."
}

variable "ssh_ingress_cidr" {
  type        = string
  description = "CIDR permitido para SSH (oficina/VPN), ej. 1.2.3.4/32."
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}

variable "data_volume_gb" {
  type    = number
  default = 20
}

variable "dns_cutover" {
  type = bool
  # Default true: el cutover ya ocurrió y este es el estado estable. Dejarlo en
  # true evita que un `apply` sin -var borre el A record de roadmap.example.com.
  default     = true
  description = "Si es true, Terraform gestiona el A record apuntando al EIP (cutover)."
}

variable "dns_ttl" {
  type    = number
  default = 60
}

variable "github_repo" {
  type        = string
  description = "Repo de GitHub que despliega, como owner/nombre. Solo su rama main puede asumir el rol."
}
