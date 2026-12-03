# Samriddhi Travels — VPS Deployment (Ubuntu 24.04)

This repository runs as one Node.js service: Express serves the built Vite/React application and the /api endpoints. SQLite is stored outside the Git checkout so releases cannot overwrite business data.

## Architecture
- Ubuntu 24.04 VPS
- Node.js 22.12+ (Node 22 LTS)
- Express + Vite production build on 127.0.0.1:3000
- Nginx public reverse proxy on port 80/443
- SQLite at /var/lib/samriddhi/tms.sqlite
- systemd service samriddhi.service

> SECURITY HOLD: This repository was public and earlier commits contained database journal files, booking-register data, and demo credentials. Deleting files from the latest branch does not erase them from Git history or existing clones/forks. Keep the repository private until history is scrubbed, rotate exposed credentials and financial identifiers, and review GitHub's sensitive-data removal guidance before making it public again.

## 1. Prepare the VPS

Create a dedicated deployment user and install prerequisites:

~~~bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG sudo deploy
sudo apt update
sudo apt install -y curl git nginx build-essential python3 make g++ sqlite3
~~~

Install Node.js 22 using the official NodeSource Node 22 setup or another trusted Node 22 LTS method. Verify node --version and npm --version. Node must be at least 22.12 for Vite 8.

Create persistent storage:

~~~bash
sudo mkdir -p /var/lib/samriddhi
sudo chown deploy:deploy /var/lib/samriddhi
sudo chmod 750 /var/lib/samriddhi
sudo mkdir -p /var/www
sudo chown deploy:deploy /var/www
~~~

## 2. Clone and build

As the deploy user:

~~~bash
cd /var/www
git clone https://github.com/alokkumarmisra/Samriddhi.git travel-agency
cd /var/www/travel-agency
npm ci
npm run lint
npm test
npm run build
~~~

The production build is served by Express; do not deploy only the dist folder to Cloudflare Pages.

## 3. Configure secrets and first owner

Create the environment file as root:

~~~bash
sudo install -m 600 -o root -g root /dev/null /etc/samriddhi.env
sudo nano /etc/samriddhi.env
~~~

Set these values (replace every example):

~~~ini
NODE_ENV=production
PORT=3000
DATABASE_PATH=/var/lib/samriddhi/tms.sqlite
OWNER_NAME=Agency Owner
OWNER_EMAIL=your-owner-email@example.com
OWNER_PASSWORD=REPLACE_WITH_A_UNIQUE_RANDOM_PASSWORD_AT_LEAST_16_CHARACTERS
DISABLE_PREVIEW_LOGIN=true
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-app-password
SMTP_SECURE=false
SMTP_FROM=your-verified-sender@example.com
~~~

Generate a strong owner password locally, for example with openssl rand -base64 32. Do not paste it into GitHub, source code, chat, or this repository. Production startup intentionally fails if the owner bootstrap credentials are missing or too short. The bootstrap creates/resets the specified owner account and disables accounts still using the old published demo password.

SMTP is required for production OTP delivery. The development OTP inbox is disabled in production.

## 4. Install systemd and Nginx

~~~bash
sudo cp deploy/systemd/samriddhi.service /etc/systemd/system/samriddhi.service
sudo cp deploy/nginx/samriddhi.conf /etc/nginx/sites-available/samriddhi
sudo ln -sfn /etc/nginx/sites-available/samriddhi /etc/nginx/sites-enabled/samriddhi
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now samriddhi
sudo systemctl reload nginx

# Permit only the service restart used by the deployment workflow:
sudo install -o root -g root -m 0440 deploy/sudoers/samriddhi-deploy /etc/sudoers.d/samriddhi-deploy
sudo visudo -cf /etc/sudoers.d/samriddhi-deploy
~~~

Check:

~~~bash
sudo systemctl status samriddhi
sudo journalctl -u samriddhi -n 100 --no-pager
curl -fsS http://127.0.0.1:3000/api/public/branding
~~~

The included Nginx template listens on port 80 for the VPS IP. Configure HTTPS before using real accounts or customer data. Use a domain name and Let's Encrypt when available; a bare IP generally cannot use the normal domain-based Certbot flow.

## 5. Firewall

Allow SSH before enabling UFW, then allow Nginx:

~~~bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
~~~

Do not expose port 3000 publicly; Express binds to 127.0.0.1 and Nginx proxies to it.

## 6. GitHub Actions deployment

The workflow .github/workflows/deploy.yml runs lint, tests and build on pushes to main, then waits for the GitHub production environment approval before SSH deployment.

In GitHub:
1. Settings → Environments → New environment → production.
2. Add a required reviewer.
3. Add environment secrets: VPS_HOST, VPS_USERNAME, VPS_SSH_KEY, and VPS_KNOWN_HOSTS.
4. Create a dedicated SSH key pair for Actions. Put only the public key in /home/deploy/.ssh/authorized_keys; store the private key in GitHub Secrets.
5. Pin the VPS host key in VPS_KNOWN_HOSTS (obtain and verify it over a trusted channel; do not blindly trust an unverified ssh-keyscan result).
6. Give the deploy user narrowly scoped passwordless permission to restart only this service, or adjust the workflow to use a root-owned deploy helper.

The remote checkout must be /var/www/travel-agency, on branch main, with no uncommitted changes. The workflow fetches origin/main, checks out the approved commit, installs dependencies, builds, restarts systemd and checks the local public-branding endpoint.

## 7. Backups

Back up SQLite using the online backup API/CLI, not by copying only the live WAL file:

~~~bash
sudo mkdir -p /var/lib/samriddhi/backups
sudo chown deploy:deploy /var/lib/samriddhi/backups
sudo -u deploy sqlite3 /var/lib/samriddhi/tms.sqlite ".backup '/var/lib/samriddhi/backups/tms-backup.sqlite'"
~~~

Restrict backup permissions, create timestamped backups, and copy encrypted backups off the VPS regularly. Test restoration before relying on backups.

## 8. Troubleshooting

~~~bash
sudo systemctl status samriddhi
sudo journalctl -u samriddhi -f
sudo nginx -t
sudo tail -f /var/log/nginx/error.log
ss -ltnp
~~~

Common causes:
- Node version below 22.12: install Node 22 LTS.
- Native SQLite build failure: install build-essential, python3, make and g++, then rerun npm ci.
- OTP unavailable: verify SMTP host, username, password, sender and provider restrictions.
- Database permission error: ensure deploy can write to /var/lib/samriddhi.
- 502 from Nginx: inspect systemd logs and confirm Express is listening on port 3000.
