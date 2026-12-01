import os
os.environ.setdefault("CURL_SSL_BACKEND", "openssl")

from mangum import Mangum
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from server import app

handler = Mangum(app, lifespan="off")
