# Archive

Decommissioned apps, kept for possible reuse. Renovate ignores this folder.

Layout: `<app>/base/` is the old `apps/base/<namespace>/<app>`, and `<app>/overlay/` holds the old per-cluster overlay files (`overlay/<cluster>/` where there were several).

To restore: `git mv archive/<app>/base apps/base/<namespace>/<app>`, then `git mv` the overlay to `apps/<cluster>/<namespace>/<app>` and change its `resources:` path back to `../../../base/<namespace>/<app>/`.

The manifests are old, so image tags and API versions are stale.

| App | Namespace |
|---|---|
| budibase | default |
| cloudberry-backup | default |
| crashplan | default |
| dashy | default |
| envoy-gateway | ? |
| esr-apache-php-app | default |
| ffmpeg | default |
| firefly | default |
| flame | default |
| focalboard | default |
| homarr | default |
| homepage-helm | default |
| keel | default |
| kubernetes-dashboard | core |
| llama-gpt | default |
| loki-stack | monitoring |
| lychee | default |
| lychee-local | default |
| odoo | default |
| ombi | default |
| organizr | default |
| paperless | ? |
| photoprism | default |
| portainer | core |
| rotki | default |
| scanopy | default |
| spotdl | ? |
| stable-diffusion-k8s | default |
| tandoor | ? |
| tdarr | default |
| uptime-kuma | default |
| wekan | default |
| wordpress-helm | default |
| wordpress-woocommerce | default |
