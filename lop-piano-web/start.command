#!/bin/sh
cd "$(dirname "$0")" || exit 1
(sleep 1; open http://localhost:8000) &
exec python3 app.py
