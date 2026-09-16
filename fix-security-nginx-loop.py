#!/usr/bin/env python3
"""Finalise the /security routing in the live nginx config.

STATE THIS STARTS FROM (measured, not assumed)
  Lines 176-178 of /etc/nginx/sites-available/nexshop:
      location = /security { expires -1; rewrite ^ /security.html break; }
      location ~ "^/security/([A-Za-z0-9_-]{8,64})$" { expires -1; try_files /security.html =404; }
      location = /security.html { return 301 /security$is_args$args; }

  Line 176 rewrites `/security` TO `/security.html`, and line 178 then redirects `/security.html`
  BACK to `/security` — an infinite loop, which is why `/security` answered 404 while
  `/security/<id>` worked.

WHAT THIS DOES
  Removes ONLY line 178. The two rules that matter stay exactly as they are. The comment above them
  is rewritten to record both traps (the unquoted-regex one and this redirect loop) so the next
  person does not reintroduce either.

SAFETY
  Validates with `nginx -t` using nginx's own exit status and restores the backup on failure.
"""

import re
import shutil
import subprocess
import sys

CONF = "/etc/nginx/sites-available/nexshop"
BACKUP = "/tmp/nexshop-before-loopfix.conf"
LOOP_RULE = re.compile(
    r"^[ \t]*location = /security\.html \{ return 301 /security\$is_args\$args; \}[ \t]*\r?\n",
    re.MULTILINE,
)

OLD_COMMENT = re.compile(
    r"^[ \t]*# Halaman keamanan akun dari tautan notifikasi login\.[\s\S]*?"
    r"(?=^[ \t]*location = /security \{)",
    re.MULTILINE,
)

NEW_COMMENT = """    # Halaman keamanan akun dari tautan notifikasi login.
    # Tautan berbentuk /security/<id-pendek>; ID dibaca oleh security-action.js
    # dari pathname, jadi Nginx cukup menyajikan satu dokumen untuk semua ID.
    #
    # DUA JEBakan yang sudah kena dan tidak boleh diulang:
    #
    # 1. Regex WAJIB dikutip. nginx memperlakukan `{` sebagai pembuka blok, jadi
    #    quantifier `{8,64}` tanpa kutip membuat parser memotong regex di situ dan
    #    `nginx -t` gagal dengan "missing closing parenthesis". Ini bukan masalah
    #    escaping shell - file-nya benar, nginx-nya yang butuh tanda kutip.
    #
    # 2. TIDAK BOLEH ada `location = /security.html { return 301 /security }`.
    #    Versi sebelumnya memasangnya, sehingga `/security` -> rewrite ke
    #    /security.html -> 301 balik ke /security -> LOOP TAK BERUJUNG. Hasilnya
    #    `/security` menjawab 404 padahal `/security/<id>` normal. Cukup satu rule
    #    yang melayani file-nya.
"""


def main():
    src = open(CONF).read()
    shutil.copy(CONF, BACKUP)

    if not LOOP_RULE.search(src):
        print("  the loop-causing redirect is not present; nothing to remove")
    else:
        src = LOOP_RULE.sub("", src)
        print("  removed: location = /security.html { return 301 /security }")

    if OLD_COMMENT.search(src):
        src = OLD_COMMENT.sub(NEW_COMMENT, src, count=1)
        print("  rewrote the comment to record both traps")

    with open(CONF, "w") as handle:
        handle.write(src)

    check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if check.returncode != 0:
        print("  nginx -t FAILED - rolling back")
        print("  " + (check.stderr or check.stdout).strip().replace("\n", "\n  ")[:400])
        shutil.copy(BACKUP, CONF)
        return 1

    print("  nginx -t: OK")
    security_rules = src.count("location = /security") + src.count('location ~ "^/security')
    html_rules = len(re.findall(r"location = /security[.]html", src))
    print(f"  /security rules      : {security_rules}")
    print(f"  /security.html rules : {html_rules}")
    print(f"  wa-gateway blocks    : {src.count('wa-gateway')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
