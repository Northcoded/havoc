# Installing Havoc

Havoc is a static website served by a tiny Node server. Pick whichever way suits you.

- [Docker Compose](#docker-compose) (recommended)
- [Docker without Compose](#docker-run)
- [Synology NAS](#synology-nas)
- [From source](#from-source)
- [Behind a reverse proxy](#behind-a-reverse-proxy)
- [Updating](#updating) · [Backing up](#backing-up) · [Removing](#removing)

## Docker Compose

**You need** Docker 20.10 or newer with the Compose plugin (`docker compose version` should print something), on a 64-bit Intel or AMD machine.

```sh
mkdir havoc && cd havoc
curl -fsSLO https://raw.githubusercontent.com/Northcoded/havoc/main/compose.yaml
curl -fsSL https://raw.githubusercontent.com/Northcoded/havoc/main/.env.example -o .env   # optional
docker compose up -d
```

First run pulls the image (about 50 MB). Then open **http://127.0.0.1:8797**, press **Unleash world** and pick a tool. Press Escape to put the page back.

Check it's healthy:

```sh
docker compose ps        # STATUS should say "healthy" after a few seconds
docker compose logs      # should say "Havoc playground http://127.0.0.1:8797"
```

### Opening it to your network

The default compose file binds to `127.0.0.1`, so only the machine running Docker can reach it. To use it from your phone or another computer, edit `.env`:

```sh
HAVOC_BIND=0.0.0.0
```

then `docker compose up -d` again and open `http://<server-ip>:8797`. Havoc has no login; see [privacy.md](privacy.md#if-you-open-it-to-the-internet) before exposing it beyond your home network.

## Docker run

```sh
docker run -d --name havoc --restart unless-stopped \
  -p 127.0.0.1:8797:8797 \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  ghcr.io/northcoded/havoc:latest
```

Drop `127.0.0.1:` from the `-p` flag to open it to your network.

## Synology NAS

Tested layout for **Container Manager** (DSM 7.2 or newer). Your Synology needs an Intel or AMD processor; the Havoc image isn't built for ARM yet. Synology's own [compatibility list](https://www.synology.com/en-global/dsm/packages/ContainerManager) shows which models run Container Manager.

1. Install **Container Manager** from Package Center if you haven't.
2. In **File Station**, create a folder for the project, for example `docker/havoc`. Havoc stores nothing in it; Container Manager just needs a home for the compose file.
3. Open **Container Manager → Project → Create**.
   - **Project name:** `havoc`
   - **Path:** the folder from step 2
   - **Source:** *Create docker-compose.yml*, and paste:

   ```yaml
   services:
     havoc:
       image: ghcr.io/northcoded/havoc:latest
       container_name: havoc
       restart: unless-stopped
       ports:
         - "8797:8797"
       read_only: true
       cap_drop: [ALL]
       security_opt: [no-new-privileges:true]
       tmpfs: [/tmp:size=8m]
       mem_limit: 256m
       pids_limit: 64
   ```

   This version opens port 8797 to your local network, which is usually what you want on a NAS.
4. Skip the web portal step, then **Done**. Container Manager pulls the image and starts it.
5. Open `http://<your-nas-ip>:8797`.

If port 8797 is taken, change the left-hand number, for example `"8798:8797"`.

To **update** on Synology: **Project → havoc → Action → Stop**, then **Image**, select `ghcr.io/northcoded/havoc`, **Update** (or delete the image), and start the project again.

If DSM's firewall is on, allow TCP 8797 from your local subnet in **Control Panel → Security → Firewall**.

## From source

**You need** Node 22 and git. No `npm install` is needed to run it.

```sh
git clone https://github.com/Northcoded/havoc.git
cd havoc
npm start        # http://127.0.0.1:8797
```

`HOST` and `PORT` change where it listens, for example `HOST=0.0.0.0 PORT=9000 npm start`.

Build your own image:

```sh
docker build -t havoc .
docker run --rm -p 127.0.0.1:8797:8797 havoc
```

## Behind a reverse proxy

Havoc needs nothing special: no websockets, no path rewriting, no headers. Point your proxy at `http://havoc:8797` (same Docker network) or `http://127.0.0.1:8797`. It serves from `/`, so give it its own hostname, such as `havoc.example.home`, rather than a sub-path.

Two browser features need HTTPS, so serving it through a proxy with a certificate unlocks them:

- **Tilt to pour** on iPhone (motion sensors are only given to secure pages)
- **Screen capture and webcam** in the Otherworld prototype (allowed on `localhost` too)

## Updating

```sh
docker compose pull
docker compose up -d
docker image prune -f    # optional: removes the old image
```

`latest` follows the `main` branch, and is only published after the automated tests pass. Each build is also tagged `sha-<commit>` if you want to pin one; set `HAVOC_TAG=sha-<commit>` in `.env`. There are no versioned releases yet.

## Backing up

There's nothing to back up. Havoc keeps no data on the server. The few preferences it remembers live in each visitor's browser (listed in [privacy.md](privacy.md)). Keep your `compose.yaml` and `.env` with the rest of your homelab config if you've changed them.

## Removing

```sh
docker compose down
docker image rm ghcr.io/northcoded/havoc:latest
```

Then delete the folder. To clear the browser-side preferences, clear site data for Havoc's address in your browser.
