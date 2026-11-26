"""Local mock provider for repeatable UI and CLI checks. No external requests."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import time


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.end_headers()

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        content = body['messages'][1]['content']
        supplied = json.loads(content[0]['text'] if isinstance(content, list) else content)
        essay = supplied['essay']
        if body['model'] == 'slow-test':
            time.sleep(3)
        criterion = 'TA' if supplied['task'] == 'Task 1' else 'TR'
        result = dict(summary='本地模拟接口结果，仅用于验证完整数据流。', estimatedBand=6,
                      scores=[[name, 6, '模拟接口测试依据'] for name in [criterion, 'CC', 'LR', 'GRA']],
                      evidenceLimitations=['本条来自测试服务，不是真实模型评分。'],
                      cards=[dict(original=essay, corrected=essay, level='green', note='模拟结果保留原文。')],
                      revision=essay, upgrade=essay, scope='测试服务未重写内容。', strengths=[], expressions=[],
                      synonyms=[], topicPhrases=[], exercise='复核图文是否正确关联。')
        if body['model'] == 'invalid-test':
            result['cards'][0]['original'] = 'A sentence absent from the supplied essay.'
        payload = json.dumps(dict(choices=[dict(finish_reason='stop', message=dict(content=json.dumps(result, ensure_ascii=False)))]), ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    print(f'Mock provider at http://127.0.0.1:{server.server_port}/v1/chat/completions', flush=True)
    server.serve_forever()
