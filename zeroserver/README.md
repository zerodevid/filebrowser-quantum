# zeroserver deployment

Custom build of FileBrowser Quantum for zeroserver (`https://file.zerodev.my.id`,
host port 8080, serves `/mnt/ssd-data`). Our changes live on the `zeroserver`
branch; `main` follows upstream.

| Task | Command |
|---|---|
| Deploy current branch | `./zeroserver/deploy.sh` |
| Roll back to previous deploy | `./zeroserver/deploy.sh --rollback` |
| Back to the official image | `./zeroserver/deploy.sh --official` |
| Pull a newer upstream release | `./zeroserver/sync-upstream.sh [tag]` then deploy |

How it works: `build.sh` builds the Vue frontend and a static linux/amd64 Go
binary on the Mac; `deploy.sh` rsyncs them to `~/filebrowser-quantum/build` on
the server, builds a thin image on top of `gtstef/filebrowser:stable` (which
provides alpine + ffmpeg), tags the old one `:previous`, and restarts via
`~/filebrowser-quantum/docker-compose.yml`.

Server layout (`~/filebrowser-quantum`): `docker-compose.yml`, `data/`
(config.yaml, database.sqlite, cache), `admin-password.txt`. The container runs
as uid/gid 100:101 to match ownership on `/mnt/ssd-data`.

Requirements on the Mac: Go (auto-downloads the toolchain in `backend/go.mod`),
Node, rsync, and `ssh zeroserver`.
