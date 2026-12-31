"""Make Kodi's stored movie trailer point at the local *-trailer file that trailarr put next to the movie.

Kodi only decides a movie's trailer when it scans or refreshes the movie. A trailer downloaded later is never
picked up, so the library keeps the YouTube plugin URL from the NFO. This writes the same value a Kodi
refresh would (movie.c19 = smb path of the local trailer) and touches nothing else.

Dry run unless APPLY=1.
"""
import os
import posixpath
import sys

import pymysql

HOST = os.environ["DB_HOST"]
USER = os.environ["DB_USER"]
PASSWORD = os.environ["DB_PASSWORD"]
DB_NAME = os.environ.get("DB_NAME", "")  # empty = highest MyVideos* schema
APPLY = os.environ.get("APPLY") == "1"

# Kodi path prefix -> where the same folder is mounted in this container.
PATH_MAP = [
    ("smb://truenas.int.sambaum.ch/media/Video/Movies-Kids/", "/media/movies/kids/"),
    ("smb://truenas.int.sambaum.ch/media/Video/Movies/", "/media/movies/default/"),
]
VIDEO_EXT = {".mkv", ".mp4", ".avi", ".m4v", ".mov", ".webm"}


def local_dir(kodi_path):
    for prefix, root in PATH_MAP:
        if kodi_path.startswith(prefix):
            return root + kodi_path[len(prefix):]
    return None


def trailer_files(folder):
    try:
        names = os.listdir(folder)
    except OSError:
        return None
    out = []
    for n in names:
        stem, ext = posixpath.splitext(n)
        if ext.lower() in VIDEO_EXT and stem.lower().endswith("-trailer"):
            out.append(n)
    return sorted(out)


def main():
    conn = pymysql.connect(host=HOST, user=USER, password=PASSWORD, connect_timeout=10, autocommit=False)
    cur = conn.cursor()
    db = DB_NAME
    if not db:
        cur.execute("show databases")
        dbs = sorted((r[0] for r in cur.fetchall() if r[0].lower().startswith("myvideos")),
                     key=lambda s: int(s[8:]) if s[8:].isdigit() else -1)
        if not dbs:
            sys.exit("no MyVideos database found")
        db = dbs[-1]
    cur.execute(f"use `{db}`")

    # Refuse to run if the schema is not what this script was written for.
    cur.execute("show columns from movie like 'c19'")
    if not cur.fetchone():
        sys.exit(f"{db}.movie has no c19 column; Kodi schema changed, not touching anything")
    cur.execute("select count(*), sum(c19 like 'smb://%' or c19 like 'plugin://%' or c19 = '' or c19 is null) from movie")
    total, plausible = cur.fetchone()
    if total and (plausible or 0) / total < 0.95:
        sys.exit(f"{db}.movie.c19 does not look like a trailer column ({plausible}/{total}); not touching anything")

    cur.execute(
        "select m.idMovie, m.c00, m.c19, p.strPath, f.strFilename "
        "from movie m join files f on f.idFile = m.idFile join path p on p.idPath = f.idPath"
    )
    rows = cur.fetchall()
    ok = changed = ambiguous = unmapped = nofile = 0
    for idm, title, current, kpath, fname in rows:
        folder = local_dir(kpath)
        if folder is None:
            unmapped += 1
            continue
        cands = trailer_files(folder)
        if cands is None:
            unmapped += 1
            continue
        if not cands:
            nofile += 1
            continue
        current = current or ""
        if current.startswith(kpath) and current[len(kpath):] in cands:
            ok += 1
            continue
        stem = posixpath.splitext(fname)[0].lower()
        exact = [c for c in cands if posixpath.splitext(c)[0].lower() == stem + "-trailer"]
        pick = exact[0] if exact else (cands[0] if len(cands) == 1 else None)
        if pick is None:
            ambiguous += 1
            print(f"AMBIGUOUS {title!r}: {cands}")
            continue
        new = kpath + pick
        print(f"{'UPDATE' if APPLY else 'WOULD UPDATE'} {title!r}\n    old: {current or '(empty)'}\n    new: {new}")
        if APPLY:
            cur.execute("update movie set c19 = %s where idMovie = %s and (c19 <=> %s)", (new, idm, current or None))
        changed += 1
    if APPLY:
        conn.commit()
    print(f"db={db} movies={len(rows)} already-ok={ok} {'updated' if APPLY else 'would-update'}={changed} "
          f"no-local-trailer={nofile} ambiguous={ambiguous} unmapped-path={unmapped}")


if __name__ == "__main__":
    main()
