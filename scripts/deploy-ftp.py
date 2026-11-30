#!/usr/bin/env python3
"""Uploads the built site (dist/) to an FTP folder over TLS. Used by .github/workflows/publish.yml.

Only files whose contents changed are sent. The server keeps .deploy-manifest.json, the files and
SHA-256 hashes from the last upload. Files listed there that the new build no longer has are deleted
at the end; anything else in the folder (files this script never uploaded) is left alone.

Settings come from the environment:
  FTP_HOST, FTP_USER, FTP_PASSWORD  the login, which should open the demo's folder and nothing above it
  FTP_TLS_NAME                      the name the server's certificate must match. Hostinger's FTP
                                    certificate is for hstgr.io and *.hstgr.io, not for the domain,
                                    so the default is hstgr.io.

Usage: python3 scripts/deploy-ftp.py [dist] [--dry-run]
  --dry-run  logs in and lists what would change, without uploading or deleting anything.
"""
import ftplib
import hashlib
import json
import os
import posixpath
import ssl
import sys
import time
from pathlib import Path

MANIFEST = '.deploy-manifest.json'
# Names that show the login opens a folder above the demo: the account (domains, public_html),
# the website (demos, wp-config.php) or the demos folder (caralarm).
TOO_HIGH = {'domains', 'public_html', 'demos', 'wp-config.php', 'caralarm'}


class FTPS(ftplib.FTP_TLS):
    """FTP over TLS. Checks the certificate against a fixed name, and reuses the control connection's
    TLS session for file transfers, which some servers require."""

    def __init__(self, tls_name, **kwargs):
        self.tls_name = tls_name
        super().__init__(context=ssl.create_default_context(), **kwargs)

    def auth(self):
        resp = self.voidcmd('AUTH TLS')
        self.sock = self.context.wrap_socket(self.sock, server_hostname=self.tls_name)
        self.file = self.sock.makefile(mode='r', encoding=self.encoding)
        return resp

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(conn, server_hostname=self.tls_name, session=self.sock.session)
        return conn, size

    @staticmethod
    def _close_tls(conn):
        try:
            conn.unwrap()
        except (OSError, ssl.SSLError):
            pass  # Some servers close the data connection without the TLS goodbye; the reply below still counts.

    def put(self, remote, data):
        self.voidcmd('TYPE I')
        with self.transfercmd(f'STOR {remote}') as conn:
            conn.sendall(data)
            self._close_tls(conn)
        return self.voidresp()

    def get(self, remote):
        self.voidcmd('TYPE I')
        chunks = []
        with self.transfercmd(f'RETR {remote}') as conn:
            while chunk := conn.recv(65536):
                chunks.append(chunk)
            self._close_tls(conn)
        self.voidresp()
        return b''.join(chunks)


def files_in(dist):
    """Every file in the build, as {path: sha256}, with / between folders."""
    return {
        p.relative_to(dist).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in sorted(dist.rglob('*'))
        if p.is_file()
    }


def parents(path):
    """a/b/c.html gives a and a/b."""
    parts = path.split('/')[:-1]
    return ['/'.join(parts[: i + 1]) for i in range(len(parts))]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry_run = '--dry-run' in sys.argv
    dist = Path(args[0] if args else 'dist')
    if not (dist / 'index.html').is_file():
        sys.exit(f'{dist} has no index.html. Build the site first.')
    missing = [k for k in ('FTP_HOST', 'FTP_USER', 'FTP_PASSWORD') if not os.environ.get(k)]
    if missing:
        sys.exit('Missing settings: ' + ', '.join(missing) + '. Add them as GitHub repository secrets.')

    started = time.monotonic()
    new = files_in(dist)
    ftp = FTPS(os.environ.get('FTP_TLS_NAME', 'hstgr.io'), timeout=60)
    ftp.connect(os.environ['FTP_HOST'], 21)
    ftp.login(os.environ['FTP_USER'], os.environ['FTP_PASSWORD'])
    ftp.prot_p()

    top = {posixpath.basename(n) for n in ftp.nlst()}
    if top & TOO_HIGH:
        sys.exit('This FTP login opens a folder above the demo (it has ' + ', '.join(sorted(top & TOO_HIGH))
                 + '). Limit the FTP account to the demo folder, so the upload cannot touch anything else.')

    try:
        old = json.loads(ftp.get(MANIFEST))
    except ftplib.error_perm:
        old = {}  # No manifest yet: the first upload sends everything.
    changed = [f for f, h in new.items() if old.get(f) != h]
    gone = sorted(f for f in old if f not in new)
    # Pages last, so a new page never points at a file that isn't there yet.
    changed.sort(key=lambda f: (f.endswith('.html'), f))
    print(f'{len(changed)} to send, {len(gone)} to delete, {len(new) - len(changed)} unchanged')
    if dry_run:
        for f in changed:
            print('  would send', f)
        for f in gone:
            print('  would delete', f)
        ftp.quit()
        return

    folders = {d for f in old for d in parents(f)}
    for f in changed:
        for d in parents(f):
            if d not in folders:
                try:
                    ftp.mkd(d)
                except ftplib.error_perm:
                    pass  # It's already there.
                folders.add(d)
        ftp.put(f, (dist / f).read_bytes())
        print('  sent', f)
    ftp.put(MANIFEST, json.dumps(new, indent=1).encode())
    for f in gone:
        try:
            ftp.delete(f)
            print('  deleted', f)
        except ftplib.error_perm as e:
            print(f'  could not delete {f}: {e}')
    ftp.quit()
    print(f'Done in {time.monotonic() - started:.1f}s')


if __name__ == '__main__':
    main()
