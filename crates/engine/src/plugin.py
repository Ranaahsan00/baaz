# Our add-on for yt-dlp, written next to it by tools.rs. Each part works alone:
# if a new yt-dlp has changed inside, it carries on without that part.

# Remember YouTube's prepared player script, which cuts every lookup after the
# first by most of its time. yt-dlp has the feature but leaves it off because it
# never deletes old copies; `forget_old_players` in tools.rs does.
try:
    from yt_dlp.extractor.youtube.jsc._builtin.ejs import EJSBaseJCP
    EJSBaseJCP._ENABLE_PREPROCESSED_PLAYER_CACHE = True
except Exception:
    pass

# On a phone the app offers the phone's own script engine through a socket
# (Scripts.kt). It compiles the code and needs a tenth of QuickJS's time.
# QuickJS does the work whenever that engine cannot.
try:
    import os
    door = os.environ.get('BAAZ_SCRIPTS')
    if door:
        import socket
        from yt_dlp.extractor.youtube.jsc._builtin.quickjs import QuickJSJCP
        quickjs = QuickJSJCP._run_js_runtime

        def run(self, script, /):
            try:
                with socket.socket(socket.AF_UNIX) as s:
                    s.settimeout(100)
                    s.connect('\0' + door)
                    s.sendall(script.encode())
                    s.shutdown(socket.SHUT_WR)
                    answer = b''.join(iter(lambda: s.recv(1 << 16), b'')).decode()
                if answer.startswith('{"type":"result"'):
                    self.logger.debug('Solved by the phone itself')
                    return answer
            except Exception as e:
                self.logger.debug(f'The phone itself could not: {e}')
            return quickjs(self, script)

        QuickJSJCP._run_js_runtime = run
except Exception:
    pass
