import http.server
import socketserver
import sys
from pathlib import Path

STATIC_DIR = Path(__file__).resolve().parent / "static"

class PlacidHubHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def do_GET(self):
        clean_path = self.path.split('?')[0].rstrip('/')
        if clean_path in ('/strategy', '/competitors', '/strategy-dashboard'):
            self.path = '/strategy_dashboard.html'
        elif clean_path == '/dashboard':
            self.path = '/dashboard.html'
        return super().do_GET()

if __name__ == '__main__':
    port = 8000
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            pass

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", port), PlacidHubHandler) as httpd:
        print(f"Placid Server running at http://localhost:{port}/", flush=True)
        print(f"  • Strategy & Competitor Dashboard: http://localhost:{port}/strategy_dashboard.html", flush=True)
        print(f"  • Conveyor & Factory Line:         http://localhost:{port}/dashboard.html", flush=True)
        print(f"  • UI Perspectives React App:       http://localhost:{port}/", flush=True)
        httpd.serve_forever()
