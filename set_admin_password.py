#!/usr/bin/env python3
"""Set or change the Bawabtek admin password.

Run in the project folder:  python3 set_admin_password.py
The password is typed hidden and never saved. Only a random salt and a
PBKDF2-SHA256 hash go into admin.js, which is what the page checks against.
"""
import getpass, hashlib, json, os, re, sys

ITER = 200_000
HERE = os.path.dirname(os.path.abspath(__file__))
TARGET = os.path.join(HERE, "admin.js")

pw = getpass.getpass("New admin password: ")
if len(pw) < 10:
    sys.exit("Use at least 10 characters. Nothing changed.")
if getpass.getpass("Repeat it: ") != pw:
    sys.exit("The two didn't match. Nothing changed.")

salt = os.urandom(16)
digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITER).hex()
line = "const ADMIN_PASS=" + json.dumps({"salt": salt.hex(), "hash": digest, "iter": ITER}) + ";"

src = open(TARGET, encoding="utf-8").read()
new, n = re.subn(r"^const ADMIN_PASS=.*;$", lambda m: line, src, count=1, flags=re.M)
if n != 1:
    sys.exit("Couldn't find the ADMIN_PASS line in admin.js. Nothing changed.")
open(TARGET, "w", encoding="utf-8").write(new)
print("Password set. Re-upload admin.js to the live site for it to take effect there.")
