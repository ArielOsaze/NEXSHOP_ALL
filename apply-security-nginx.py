#!/usr/bin/env python3
"""Insert the /security routing block into the LIVE nginx config, safely.

WHY A SCRIPT AND NOT sed/awk
  The block contains `$is_args$args` and a regex with `{8,64}`, both of which the shell happily
  expands. A first attempt did this with awk inside an SSH command and produced
  `^/security/([A-Za-z0-9_-]` — a broken regex that made `nginx -t` fail. This file is uploaded and
  executed, so nothing rewrites the block on the way in.

WHY IT INSERTS INSTEAD OF COPYING THE REPO CONFIG
  MEASURED: the repo's `nginx-nexshop.conf` is NOT the same as the live config. The live one carries
  a `/wa-gateway/` proxy block that the repo does not have, and a CSP hash list that differs from
  the repo's (the repo's is stale). Overwriting the live file with the repo's would have dropped the
  WhatsApp gateway and broken inline scripts. So only the three new `location` rules are added.

SAFETY
  1. Refuses to run if the block is already present (idempotent).
  2. Refuses to run if the anchor line is missing, rather than guessing a position.
  3. Validates with `nginx -t` and rolls back on failure, checking nginx's OWN exit status.
  4. Reports the /wa-gateway block count before and after, so a lost block is impossible to miss.
"""

import re
import shutil
import subprocess
import sys

CONF = "/etc/nginx/sites-available/nexshop"
BACKUP = "/tmp/nexshop-pre-security.conf"
BLOCK_FILE = "/tmp/security-block.txt"
ANCHOR = "    location = /legalitas/ { return 301 /legalitas; }"


def block_count(text, needle):
    return text.count(needle)


def main():
    block = open(BLOCK_FILE).read().rstrip("\n")
    src = open(CONF).read()

    # Remove any previously inserted /security block first, so this script can also REPAIR a broken
    # one. MEASURED: the first insertion produced an unquoted regex, and nginx treats `{` in a regex
    # as the start of a block — it truncated the pattern to `^/security/([A-Za-z0-9_-]` and refused
    # to load. Re-running must therefore fix it rather than report "already present".
    existing = re.search(
        r"\n[ \t]*# Halaman keamanan akun dari tautan notifikasi login\.[\s\S]*?"
        r"location ~ \"?\^/security/\[A-Za-z0-9_-\]\{8,64\}\)\$\"?[^\n]*\n",
        src,
    )
    if existing:
        src = src[:existing.start()] + "\n" + src[existing.end():]
        print("  removed a previously inserted /security block (repairing)")

    # Remove the redirect rule that caused an infinite loop:
    #   location = /security.html { return 301 /security$is_args$args; }
    # With `location = /security` rewriting TO /security.html, that rule bounced the request
    # straight back, so `/security` could never resolve.
    loop_rule = re.compile(
        r"[ \t]*location = /security\.html \{ return 301 /security\$is_args\$args; \}\n"
    )
    if loop_rule.search(src):
        src = loop_rule.sub("", src)
        print("  removed the /security.html redirect that caused a loop")

    if ANCHOR not in src:
        print("  ANCHOR NOT FOUND — refusing to guess an insertion point")
        return 2

    before_wa = block_count(src, "wa-gateway")
    before_lines = src.count("\n")

    if "location = /security" in src:
        print("  security block still present after the repair pass — refusing to duplicate it")
        return 3

    new = src.replace(ANCHOR, ANCHOR + "\n\n" + block, 1)

    shutil.copy(CONF, BACKUP)
    with open(CONF, "w") as handle:
        handle.write(new)

    check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if check.returncode != 0:
        print("  nginx -t FAILED — rolling back")
        print("  " + (check.stderr or check.stdout).strip().replace("\n", "\n  ")[:500])
        shutil.copy(BACKUP, CONF)
        return 1

    after_wa = block_count(new, "wa-gateway")
    print("  nginx -t: OK")
    print(f"  security blocks : {block_count(new, 'location = /security')}")
    print(f"  wa-gateway      : {before_wa} -> {after_wa}"
          + ("  (UNCHANGED)" if before_wa == after_wa else "  *** CHANGED — INVESTIGATE ***"))
    print(f"  lines           : {before_lines} -> {new.count(chr(10))} (+{new.count(chr(10)) - before_lines})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
