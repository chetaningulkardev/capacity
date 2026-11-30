#!/usr/bin/env python3
"""Summarise Gradle test results into a compact table."""
import glob
import sys
import xml.etree.ElementTree as ET

total = failures = skipped = 0
rows = []

for path in sorted(glob.glob('build/test-results/test/*.xml')):
    root = ET.parse(path).getroot()
    tests = int(root.get('tests', 0))
    fails = int(root.get('failures', 0)) + int(root.get('errors', 0))
    skips = int(root.get('skipped', 0))
    total += tests
    failures += fails
    skipped += skips
    rows.append((root.get('name'), tests, fails, skips))

width = max((len(r[0]) for r in rows), default=10)
for name, tests, fails, skips in rows:
    status = 'PASS' if fails == 0 else 'FAIL'
    print(f'{status}  {name:<{width}}  tests={tests:<4} failures={fails}  skipped={skips}')

print()
print(f'TOTAL: {total} tests, {failures} failures, {skipped} skipped')
sys.exit(1 if failures else 0)

