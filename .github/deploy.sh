#!/bin/bash
# Installed by an administrator as /usr/local/sbin/forma-deploy.
set -euo pipefail
exec 9>/run/forma-deploy.lock
flock -w 300 9
cd /opt/forma
stage=$(mktemp -d /opt/forma/release.XXXXXXXX)
chown forma:forma "$stage"
chmod 755 "$stage"
sudo -u forma tar xzf - --no-same-owner -C "$stage"
if ! cmp -s app/requirements.txt "$stage/requirements.txt"; then
    sudo -u forma venv/bin/python -m pip install -r "$stage/requirements.txt"
fi
sudo -u forma bash -e -c '
    cd "$1"
    set -a
    source /opt/forma/config
    set +a
    python=/opt/forma/venv/bin/python
    "$python" manage.py check
    "$python" manage.py collectstatic --noinput --verbosity 0
    "$python" manage.py migrate --noinput
' bash "$stage"

healthy() {
    for attempt in {1..15}; do
        if curl -s --max-time 5 --unix-socket /run/forma/web.sock \
            -H 'Host: hyperforma.ir' -H 'X-Forwarded-Proto: https' \
            -o /dev/null -w '%{http_code}' http://localhost/ | grep -qx 200; then
            return 0
        fi
        sleep 2
    done
    return 1
}

previous="$stage.previous"
mv app "$previous"
if ! mv "$stage" app; then
    mv "$previous" app
    exit 1
fi
if systemctl restart forma.service && healthy; then
    if [[ -f app/REVISION ]]; then
        sudo -u forma grep -Ex '[0-9a-f]{40}' app/REVISION
    fi
    rm -rf -- "$previous"
else
    mv app "$stage"
    mv "$previous" app
    systemctl restart forma.service
    exit 1
fi
