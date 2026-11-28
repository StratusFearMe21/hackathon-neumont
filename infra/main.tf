locals {
  sync_name = "${var.project_name}-sync"
  sync_url = (var.sync_domain != ""
    ? "https://${var.sync_domain}"
    : "https://${local.sync_name}.${var.workers_dev_subdomain}.workers.dev"
  )
}

# Shared secret: Next.js signs short-lived room tokens with it, the sync Worker
# verifies them before handing the WebSocket to a room's Durable Object.
# Copy it into the Next.js app's env with `terraform output -raw room_token_secret`.
resource "random_password" "room_token_secret" {
  length  = 48
  special = false
}

resource "cloudflare_r2_bucket" "whiteboard_assets" {
  account_id = var.cloudflare_account_id
  name       = "${var.project_name}-whiteboard-assets"
}

# tldraw sync Worker + one Durable Object per whiteboard room
resource "cloudflare_workers_script" "sync" {
  account_id          = var.cloudflare_account_id
  script_name         = local.sync_name
  main_module         = "index.js"
  content_file        = var.sync_worker_bundle
  content_sha256      = filesha256(var.sync_worker_bundle)
  compatibility_date  = "2025-09-01"
  compatibility_flags = ["nodejs_compat"]

  bindings = [
    {
      type       = "durable_object_namespace"
      name       = "TLDRAW_DURABLE_OBJECT"
      class_name = "TldrawDurableObject"
    },
    {
      type        = "r2_bucket"
      name        = "TLDRAW_BUCKET"
      bucket_name = cloudflare_r2_bucket.whiteboard_assets.name
    },
    {
      type = "secret_text"
      name = "ROOM_TOKEN_SECRET"
      text = random_password.room_token_secret.result
    },
    {
      type = "plain_text"
      name = "ALLOWED_ORIGINS"
      text = join(",", var.allowed_origins)
    },
  ]

  # SQLite-backed DOs are the only kind on the Workers Free plan.
  # v1 (new_sqlite_classes = ["TldrawDurableObject"]) is already applied to the deployed Worker,
  # and uploads must send its current tag as old_tag. Add class changes under a new new_tag.
  migrations = {
    old_tag = "v1"
    new_tag = "v1"
  }

  observability = {
    enabled = true
  }
}

resource "cloudflare_workers_script_subdomain" "sync" {
  account_id       = var.cloudflare_account_id
  script_name      = cloudflare_workers_script.sync.script_name
  enabled          = true
  previews_enabled = false
}

# Cloudflare creates the DNS record and certificate for this hostname.
resource "cloudflare_workers_custom_domain" "sync" {
  count = var.sync_domain != "" ? 1 : 0

  account_id = var.cloudflare_account_id
  zone_id    = var.cloudflare_zone_id
  hostname   = var.sync_domain
  service    = cloudflare_workers_script.sync.script_name
}
