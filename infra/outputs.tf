output "sync_url" {
  description = "Set as NEXT_PUBLIC_SYNC_URL in the Next.js app. Clients connect to wss://.../connect/<roomId>?token=..."
  value       = local.sync_url
}

output "room_token_secret" {
  description = "Set as ROOM_TOKEN_SECRET in the Next.js app (Vercel + .env.local) and apps/sync-worker/.dev.vars."
  value       = random_password.room_token_secret.result
  sensitive   = true
}
