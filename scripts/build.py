"""Build portable, self-contained pages using only the Python standard library."""

import argparse
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]


def validate_library(library):
    if not isinstance(library, dict):
        raise ValueError('The library must be a JSON object.')
    records = library.get('records')
    if not isinstance(records, list) or not records:
        raise ValueError('The library must contain at least one record.')
    if not isinstance(library.get('images'), dict):
        raise ValueError('images must be an object.')
    identifiers = set()
    for record in records:
        for key in ['id', 'title', 'task', 'prompt', 'original', 'revision', 'upgrade', 'scope', 'band', 'summary', 'exercise', 'raw']:
            if not isinstance(record.get(key), str):
                raise ValueError(f'Record field {key} must be a string.')
        if record['id'] in identifiers:
            raise ValueError(f'Duplicate record ID: {record["id"]}')
        identifiers.add(record['id'])
        if record['task'] not in ['Task 1', 'Task 2']:
            raise ValueError('task must be Task 1 or Task 2.')
        for key in ['cards', 'scores', 'synonyms', 'topicPhrases', 'expressions', 'strengths']:
            if not isinstance(record.get(key), list):
                raise ValueError(f'Record field {key} must be an array.')
        for card in record['cards']:
            if card.get('level') not in ['red', 'orange', 'blue', 'green']:
                raise ValueError('Unknown correction colour.')
            for key in ['original', 'corrected', 'note']:
                if not isinstance(card.get(key), str):
                    raise ValueError(f'Card field {key} must be a string.')
            if card['original'] not in record['original']:
                raise ValueError('Correction text must occur exactly in the original.')
        for word in record['synonyms']:
            if word.get('source') not in record['original'] or not isinstance(word.get('alternatives'), list):
                raise ValueError('Synonym source must occur in the original and alternatives must be an array.')
        for phrase in record['topicPhrases']:
            if phrase.get('source') not in record['original']:
                raise ValueError('Topic phrase must occur in the original.')
            for key in ['category', 'meaning', 'example']:
                if not isinstance(phrase.get(key), str):
                    raise ValueError(f'Topic field {key} must be a string.')
        for name in record['prompt'].split('![[')[1:]:
            image = name.split(']]', 1)[0]
            if image not in library['images']:
                raise ValueError(f'Missing image: {image}')
    for image in library['images'].values():
        if not isinstance(image, str) or not image.startswith(('data:image/png;base64,', 'data:image/jpeg;base64,', 'data:image/webp;base64,', 'data:image/svg+xml;base64,')):
            raise ValueError('Images must be embedded PNG, JPEG, WebP or SVG data URLs.')


def build(data_path, output_directory=ROOT):
    output_directory = Path(output_directory)
    output_directory.mkdir(parents=True, exist_ok=True)
    library = json.loads(data_path.read_text(encoding='utf-8'))
    validate_library(library)
    source = ROOT / 'src' / 'review'
    shell = (source / 'shell.html').read_text(encoding='utf-8')
    styles = (source / 'styles.css').read_text(encoding='utf-8')
    script = '\n'.join((source / name).read_text(encoding='utf-8') for name in ['core.js', 'interactions.js', 'init.js'])
    # Escaping every '<' prevents essay text containing </script> from closing the script element.
    payload = json.dumps(library, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    script = script.replace('"__REVIEW_DATA__"', payload)
    page = shell.replace('/*__REVIEW_CSS__*/', styles).replace('/*__REPORT_SCRIPT__*/', script)
    (output_directory / 'review').mkdir(exist_ok=True)
    (output_directory / 'review' / 'index.html').write_text(page, encoding='utf-8')
    (output_directory / 'practice').mkdir(exist_ok=True)
    for exercise in (ROOT / 'src' / 'practice').glob('set-*.html'):
        shutil.copyfile(exercise, output_directory / 'practice' / exercise.name)
    home = (ROOT / 'src' / 'index.html').read_text(encoding='utf-8')
    home = home.replace('/*__GUIDE_CSS__*/', (ROOT / 'src' / 'guide.css').read_text(encoding='utf-8'))
    home = home.replace('/*__GUIDE_SCRIPT__*/', (ROOT / 'src' / 'guide.js').read_text(encoding='utf-8'))
    (output_directory / 'index.html').write_text(home, encoding='utf-8')
    assets = output_directory / 'assets'
    assets.mkdir(exist_ok=True)
    shared = (ROOT / 'src' / 'shared.js').read_text(encoding='utf-8')
    prompt = (ROOT / 'prompts' / 'writing-review.md').read_text(encoding='utf-8')
    schema = json.loads((ROOT / 'data' / 'analysis.schema.json').read_text(encoding='utf-8'))
    shared = shared.replace('"__REVIEW_PROMPT__"', json.dumps(prompt, ensure_ascii=False))
    shared = shared.replace('"__ANALYSIS_SCHEMA__"', json.dumps(schema, ensure_ascii=False))
    (assets / 'writing-lab.js').write_text(shared, encoding='utf-8')
    shutil.copyfile(ROOT / 'src' / 'workspace-store.js', assets / 'workspace-store.js')
    composer = (ROOT / 'src' / 'workspace.html').read_text(encoding='utf-8')
    composer = composer.replace('/*__WORKSPACE_CSS__*/', (ROOT / 'src' / 'workspace.css').read_text(encoding='utf-8'))
    composer = composer.replace('/*__WORKSPACE_SCRIPT__*/', (ROOT / 'src' / 'workspace.js').read_text(encoding='utf-8'))
    (output_directory / 'workspace.html').write_text(composer, encoding='utf-8')
    if output_directory.resolve() != ROOT:
        shutil.copytree(ROOT / 'docs', output_directory / 'docs', dirs_exist_ok=True)
    print(f'Built review with {len(library["records"])} records and four practice sets.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, default=ROOT / 'data' / 'review-library.json')
    parser.add_argument('--output', type=Path, default=ROOT)
    arguments = parser.parse_args()
    build(arguments.data, arguments.output)
