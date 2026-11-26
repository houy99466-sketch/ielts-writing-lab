import hashlib
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest

from mock_service import Handler

ROOT = Path(__file__).resolve().parents[1]


class WorkspaceFlow(unittest.TestCase):
    def test_image_question_analysis_round_trip_and_private_build(self):
        scratch_root = ROOT / 'local' / 'tests'
        scratch_root.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=scratch_root) as scratch:
            directory = Path(scratch)
            workspace = directory / 'workspace.json'
            essay = directory / 'essay.txt'
            essay.write_text('The chart shows a steady increase in bus use.', encoding='utf-8')
            question = directory / 'question.txt'
            question.write_text('Describe the main changes in the chart.', encoding='utf-8')

            def run(*arguments, success=True, environment=None):
                process = subprocess.run([sys.executable, str(ROOT / 'scripts' / 'writing_cli.py'), '--workspace', str(workspace), *arguments], capture_output=True, text=True, encoding='utf-8', env=environment)
                self.assertEqual(process.returncode == 0, success, process.stderr)
                return process.stdout if success else process.stderr

            run('init')
            added = json.loads(run('add', '--title', 'Image-only question', '--task', 'Task 1', '--kind', 'chart',
                                   '--image', str(ROOT / 'data' / 'question-images' / 'c18-t4-task-1.png'), '--essay-file', str(essay)))
            run('add', '--title', 'Text question', '--task', 'Task 2', '--kind', 'opinion', '--question-text-file', str(question), '--essay-file', str(essay))
            self.assertEqual(len(json.loads(run('list'))), 2)
            server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                configuration = json.loads((ROOT / 'data' / 'api-config.example.json').read_text(encoding='utf-8'))
                configuration.update(endpoint=f'http://127.0.0.1:{server.server_port}/v1/chat/completions', model='mock-test', vision=True)
                config = directory / 'config.json'
                config.write_text(json.dumps(configuration), encoding='utf-8')
                environment = dict(os.environ, WRITING_LAB_API_KEY='terminal-test-credential')
                run('analyze', added['attemptId'], '--config', str(config), environment=environment)
                self.assertNotIn('terminal-test-credential', workspace.read_text(encoding='utf-8'))
                stored = json.loads(workspace.read_text(encoding='utf-8'))
                self.assertEqual(stored['attempts'][0]['status'], 'analyzed')
                self.assertEqual(stored['attempts'][0]['essay'], essay.read_text(encoding='utf-8'))
                configuration['model'] = 'invalid-test'
                config.write_text(json.dumps(configuration), encoding='utf-8')
                previous = workspace.read_bytes()
                rejected = run('analyze', added['attemptId'], '--config', str(config), success=False, environment=environment)
                self.assertIn('原句', rejected)
                self.assertEqual(previous, workspace.read_bytes())
                export = directory / 'export.json'
                run('export', '--output', str(export))
                run('import', str(export))
                incoming = json.loads(export.read_text(encoding='utf-8'))
                incoming['attempts'][0]['essay'] = 'Changed text under the same ID.'
                incoming['attempts'][0]['analyses'] = []
                incoming['attempts'][0]['status'] = 'saved'
                export.write_text(json.dumps(incoming), encoding='utf-8')
                previous = workspace.read_bytes()
                rejected = run('import', str(export), success=False)
                self.assertIn('different content', rejected)
                self.assertEqual(previous, workspace.read_bytes())
                public_page = ROOT / 'review' / 'index.html'
                public_hash = hashlib.sha256(public_page.read_bytes()).hexdigest()
                site = directory / 'site'
                run('build-private', '--output', str(site))
                self.assertEqual(public_hash, hashlib.sha256(public_page.read_bytes()).hexdigest())
                self.assertIn(added['attemptId'], (site / 'review' / 'index.html').read_text(encoding='utf-8'))
                self.assertTrue((site / 'assets' / 'writing-lab.js').exists())
            finally:
                server.shutdown()
                server.server_close()


if __name__ == '__main__':
    unittest.main()
