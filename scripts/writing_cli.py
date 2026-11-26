"""Manage private writing workspaces and call Chat Completions compatible services."""

import argparse
import base64
from contextlib import contextmanager
from datetime import datetime, timezone
import getpass
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
FORMAT = 'writing-lab-workspace-v1'


def bridge(operation, **arguments):
    node = shutil.which('node')
    if not node:
        raise ValueError('This CLI needs Node.js 18 or newer for the shared validation engine.')
    payload = json.dumps(dict(operation=operation, **arguments), ensure_ascii=False)
    process = subprocess.run([node, str(ROOT / 'scripts' / 'workspace-bridge.js')], input=payload,
                             text=True, encoding='utf-8', capture_output=True, cwd=ROOT)
    try:
        response = json.loads(process.stdout)
    except json.JSONDecodeError as error:
        raise ValueError('The shared engine could not start. Run python scripts/build.py first.') from error
    if not response['ok']:
        raise ValueError(response['error'])
    return response['result']


def now():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def load_workspace(path):
    if not path.exists():
        return dict(format=FORMAT, questions=[], attempts=[])
    workspace = json.loads(path.read_text(encoding='utf-8-sig'))
    return bridge('validate', workspace=workspace)


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix='.writing-', suffix='.json', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'w', encoding='utf-8') as output:
            json.dump(value, output, ensure_ascii=False, indent=2)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


@contextmanager
def editing(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    lock = path.with_suffix(path.suffix + '.lock')
    try:
        descriptor = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError as error:
        raise ValueError('Another terminal is editing this workspace. Close it before retrying.') from error
    try:
        os.close(descriptor)
        workspace = load_workspace(path)
        yield workspace
        bridge('validate', workspace=workspace)
        atomic_json(path, workspace)
    finally:
        lock.unlink(missing_ok=True)


def image_entry(path):
    content = path.read_bytes()
    if len(content) > 5 * 1024 * 1024:
        raise ValueError('Each image must be 5 MB or smaller.')
    if content.startswith(b'\x89PNG\r\n\x1a\n'):
        media_type = 'image/png'
    elif content.startswith(b'\xff\xd8\xff'):
        media_type = 'image/jpeg'
    elif content.startswith(b'RIFF') and content[8:12] == b'WEBP':
        media_type = 'image/webp'
    else:
        raise ValueError('Question images must contain PNG, JPEG or WebP data.')
    return dict(id='image-' + str(uuid.uuid4()), dataUrl='data:' + media_type + ';base64,' + base64.b64encode(content).decode('ascii'))


def selected(workspace, identifier):
    attempt = next((item for item in workspace['attempts'] if item['id'] == identifier), None)
    if attempt is None:
        raise ValueError('Attempt ID not found. Use the list command to read exact IDs.')
    question = next(item for item in workspace['questions'] if item['id'] == attempt['questionId'])
    return question, attempt


def add(args):
    if args.essay_file.suffix.lower() not in ['.txt', '.md']:
        raise ValueError('Essay input must be a text or Markdown file.')
    essay = args.essay_file.read_text(encoding='utf-8-sig')
    with editing(args.workspace) as workspace:
        if args.question_id:
            if args.image or args.question_text_file:
                raise ValueError('Existing questions keep their original text and images. Create a new question to change them.')
            question = next((item for item in workspace['questions'] if item['id'] == args.question_id), None)
            if question is None:
                raise ValueError('Question ID not found.')
        else:
            if not args.title or not args.task:
                raise ValueError('New questions need --title and --task.')
            timestamp = now()
            question = dict(id='q-' + str(uuid.uuid4()), title=args.title, task=args.task,
                            kind=args.kind, topic=args.topic,
                            promptText=args.question_text_file.read_text(encoding='utf-8-sig') if args.question_text_file else '',
                            images=[image_entry(path) for path in args.image], createdAt=timestamp, updatedAt=timestamp)
            workspace['questions'].append(question)
        timestamp = now()
        attempt = dict(id='a-' + str(uuid.uuid4()), questionId=question['id'], essay=essay,
                       status='draft' if args.draft else 'saved', analyses=[], createdAt=timestamp, updatedAt=timestamp)
        workspace['attempts'].append(attempt)
    print(json.dumps(dict(questionId=question['id'], attemptId=attempt['id']), ensure_ascii=False))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, file_pointer, code, message, headers, new_url):
        raise urllib.error.HTTPError(request.full_url, code, 'Redirect refused', headers, file_pointer)


def analyze(args):
    workspace = load_workspace(args.workspace)
    question, attempt = selected(workspace, args.attempt_id)
    configuration = json.loads(args.config.read_text(encoding='utf-8-sig'))
    request_data = bridge('request', question=question, attempt=attempt, config=configuration)
    config = request_data['config']
    key = ''
    if config['authMode'] == 'bearer':
        key = os.environ.get(args.key_env) or getpass.getpass('API Key (not saved): ')
        if not key.strip():
            raise ValueError('API Key is required for Bearer authentication.')
    headers = {'Content-Type': 'application/json'}
    if config['authMode'] == 'bearer':
        headers['Authorization'] = 'Bearer ' + key.strip()
    request = urllib.request.Request(config['endpoint'], data=json.dumps(request_data['body'], ensure_ascii=False).encode(),
                                     headers=headers, method='POST')
    try:
        opener = urllib.request.build_opener(NoRedirect())
        with opener.open(request, timeout=config['timeoutSeconds']) as response:
            raw = response.read(4000001)
        if len(raw) > 4000000:
            raise ValueError('The AI response exceeds the size limit.')
        result = bridge('response', response=json.loads(raw), essay=attempt['essay'], task=question['task'], apiKey=key)
    except urllib.error.HTTPError as error:
        raise ValueError(f'The service returned HTTP {error.code}. Check the URL, model, parameters and authentication.') from error
    except urllib.error.URLError as error:
        raise ValueError('The service could not be reached. Check the exact endpoint and network connection.') from error
    finally:
        key = ''
    with editing(args.workspace) as current:
        live_question, live_attempt = selected(current, args.attempt_id)
        if live_attempt['updatedAt'] != attempt['updatedAt'] or live_question['updatedAt'] != question['updatedAt']:
            raise ValueError('The input changed during analysis. The previous record has not been overwritten.')
        endpoint = urllib.parse.urlsplit(config['endpoint'])
        live_attempt['analyses'].append(dict(id='r-' + str(uuid.uuid4()), createdAt=now(), model=config['model'],
                                             endpointOrigin=endpoint.scheme + '://' + endpoint.netloc, result=result))
        live_attempt['status'] = 'analyzed'
        live_attempt['updatedAt'] = now()
    print('Analysis validated and saved. Export the workspace or run build-private to view the report.')


def merge(args):
    incoming = bridge('validate', workspace=json.loads(args.input.read_text(encoding='utf-8-sig')))
    with editing(args.workspace) as current:
        for field in ['questions', 'attempts']:
            known = {item['id']: item for item in current[field]}
            for item in incoming[field]:
                if item['id'] in known and known[item['id']] != item:
                    raise ValueError('An existing ID has different content. No records have been overwritten.')
                if item['id'] not in known:
                    current[field].append(item)
    print('Workspace merged.')


def private_site(args):
    destination = args.output.resolve()
    if destination == ROOT:
        raise ValueError('Private builds must use a separate output directory.')
    workspace = load_workspace(args.workspace)
    personal = bridge('library', workspace=workspace)
    library = json.loads((ROOT / 'data' / 'review-library.json').read_text(encoding='utf-8'))
    library['records'].extend(personal['records'])
    library['images'].update(personal['images'])
    data_path = args.workspace.parent / 'private-review-library.json'
    atomic_json(data_path, library)
    specification = importlib.util.spec_from_file_location('writing_build', ROOT / 'scripts' / 'build.py')
    builder = importlib.util.module_from_spec(specification)
    specification.loader.exec_module(builder)
    builder.build(data_path, destination)
    print('Private site saved at ' + str(destination / 'index.html'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', type=Path, default=ROOT / 'local' / 'workspace.json')
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('init')
    add_parser = commands.add_parser('add')
    add_parser.add_argument('--title')
    add_parser.add_argument('--task', choices=['Task 1', 'Task 2'])
    add_parser.add_argument('--kind', default='other')
    add_parser.add_argument('--topic', default='')
    add_parser.add_argument('--question-id')
    add_parser.add_argument('--question-text-file', type=Path)
    add_parser.add_argument('--image', type=Path, action='append', default=[])
    add_parser.add_argument('--essay-file', type=Path, required=True)
    add_parser.add_argument('--draft', action='store_true')
    listing = commands.add_parser('list')
    listing.add_argument('--task', choices=['Task 1', 'Task 2'])
    listing.add_argument('--status', choices=['draft', 'saved', 'analyzed'])
    importer = commands.add_parser('import')
    importer.add_argument('input', type=Path)
    exporter = commands.add_parser('export')
    exporter.add_argument('--output', type=Path, required=True)
    ai = commands.add_parser('analyze')
    ai.add_argument('attempt_id')
    ai.add_argument('--config', type=Path, required=True)
    ai.add_argument('--key-env', default='WRITING_LAB_API_KEY')
    prompt = commands.add_parser('prompt')
    prompt.add_argument('attempt_id')
    prompt.add_argument('--output', type=Path, required=True)
    build = commands.add_parser('build-private')
    build.add_argument('--output', type=Path, default=ROOT / 'local' / 'site')
    args = parser.parse_args()
    if args.command == 'init':
        with editing(args.workspace):
            pass
        print('Private workspace is ready.')
    elif args.command == 'add':
        add(args)
    elif args.command == 'import':
        merge(args)
    elif args.command == 'analyze':
        analyze(args)
    elif args.command == 'build-private':
        private_site(args)
    elif args.command == 'export':
        atomic_json(args.output, load_workspace(args.workspace))
        print('Workspace exported.')
    elif args.command == 'prompt':
        question, attempt = selected(load_workspace(args.workspace), args.attempt_id)
        atomic_json(args.output, bridge('prompt', question=question, attempt=attempt))
        print('Prompt and images exported without credentials.')
    else:
        workspace = load_workspace(args.workspace)
        questions = {item['id']: item for item in workspace['questions']}
        rows = [dict(id=item['id'], questionId=item['questionId'], title=questions[item['questionId']]['title'],
                     task=questions[item['questionId']]['task'], status=item['status'], analyses=len(item['analyses']))
                for item in workspace['attempts']
                if (not args.task or questions[item['questionId']]['task'] == args.task)
                and (not args.status or item['status'] == args.status)]
        print(json.dumps(rows, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    try:
        main()
    except (ValueError, OSError, json.JSONDecodeError) as error:
        print('Error: ' + str(error), file=sys.stderr)
        sys.exit(1)
