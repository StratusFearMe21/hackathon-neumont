variable "project_name" {
  description = "Prefix for the sync Worker and the R2 bucket."
  type        = string
  default     = "coachroom"
}

variable "cloudflare_api_token" {
  description = "Cloudflare API token with Workers Scripts:Edit and Workers R2 Storage:Edit."
  type        = string
  sensitive   = true
}

variable "cloudflare_account_id" {
  type = string
}

variable "workers_dev_subdomain" {
  description = "Your account's workers.dev subdomain (Workers & Pages > Overview), e.g. \"tyson\" for tyson.workers.dev."
  type        = string
}

variable "allowed_origins" {
  description = "Origins of the Next.js app allowed to call the Worker's upload and unfurl endpoints."
  type        = list(string)
  default     = ["http://localhost:3000"]
}

variable "sync_worker_bundle" {
  description = "Bundled Worker module. Build it with `npm run build` in apps/sync-worker."
  type        = string
  default     = "../apps/sync-worker/dist/index.js"
}

variable "sync_domain" {
  description = "Optional custom hostname for the sync Worker, e.g. \"sync.example.com\". The domain must be on Cloudflare."
  type        = string
  default     = ""
}

variable "cloudflare_zone_id" {
  description = "Zone ID of the domain sync_domain belongs to (domain Overview page, right sidebar). Required when sync_domain is set."
  type        = string
  default     = ""
}
