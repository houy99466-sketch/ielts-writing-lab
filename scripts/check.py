"""Check release data, local links, privacy markers, and JavaScript syntax."""

import importlib.util
import json
from html.parser import HTMLParser
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = []

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        for name in ['href', 'src']:
            value = attributes.get(name, '')
            if value:
                self.targets.append(value)


def check():
    specification = importlib.util.spec_from_file_location('writing_build', ROOT / 'scripts' / 'build.py')
    builder = importlib.util.module_from_spec(specification)
    specification.loader.exec_module(builder)
    data = json.loads((ROOT / 'data' / 'review-library.json').read_text(encoding='utf-8'))
    builder.validate_library(data)
    pages = [ROOT / 'index.html', ROOT / 'workspace.html', ROOT / 'review' / 'index.html', ROOT / 'docs' / 'usage.html', ROOT / 'docs' / 'terminal.html']
    pages.extend(sorted((ROOT / 'practice').glob('*.html')))
    if len(pages) != 9:
        raise ValueError('Expected home, workspace, review, two guides and four practice pages.')
    scripts = []
    for page in pages:
        text = page.read_text(encoding='utf-8')
        if re.search(r'/\*__[A-Z_]+__\*/', text):
            raise ValueError(f'Unresolved build placeholder in {page.name}')
        parser = Links()
        parser.feed(text)
        for link in parser.targets:
            parsed = urlsplit(link)
            if parsed.scheme or parsed.netloc or not parsed.path:
                continue
            target = (page.parent / unquote(parsed.path)).resolve()
            if not target.is_relative_to(ROOT) or not target.exists():
                raise ValueError(f'Broken local link from {page.name}: {link}')
        scripts.extend(re.findall(r'<script[^>]*>(.*?)</script>', text, re.S))
    markers = re.compile(
        r'(?<![A-Za-z0-9])[A-Za-z]:[\\/]|file:/{3}|'
        r'codex' + r'-clipboard-|gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{24,}|'
        r'[A-Za-z0-9._%+-]+@(?:qq|163|126)\.com'
    )
    for path in ROOT.rglob('*'):
        if not path.is_file() or any(part in {'.git', '__pycache__', 'local', 'exports', 'backups', 'node_modules'} for part in path.relative_to(ROOT).parts):
            continue
        if path.suffix in {'.html', '.json', '.js', '.css', '.md', '.yml', '.txt', '.py'}:
            if markers.search(path.read_text(encoding='utf-8')):
                raise ValueError(f'Private path or identifier found in {path.relative_to(ROOT)}')
    references = [record for record in data['records'] if record.get('contentKind') == 'reference']
    for record in references:
        if record['scores'] or record['revision'] or record.get('recordDate') or record.get('time'):
            raise ValueError('Reference entries must not contain personal assessments or study dates.')
        if re.search(r'\b(my niece|my classmates|when I was|In my experience)\b', record['original'], re.I):
            raise ValueError('A personal anecdote remains in reference text.')
    node = shutil.which('node')
    if node:
        with tempfile.TemporaryDirectory(prefix='syntax-', dir=ROOT) as scratch:
            for index, script in enumerate(scripts):
                path = Path(scratch) / f'page-{index}.js'
                path.write_text(script, encoding='utf-8')
                subprocess.run([node, '--check', str(path)], check=True, capture_output=True)
        for path in (ROOT / 'assets').glob('*.js'):
            subprocess.run([node, '--check', str(path)], check=True, capture_output=True)
    else:
        print('Node.js is unavailable. JavaScript syntax check skipped.')
    print(f'PASS: {len(pages)} pages, local links, embedded data, privacy markers and {len(scripts)} inline scripts.')


if __name__ == '__main__':
    check()
