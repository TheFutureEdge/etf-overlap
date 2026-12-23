"""Rebuild the dated snapshot from the SEC Q3 2026 N-PORT zip using Python 3."""
import csv
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

# Each accession identifies one portfolio. Vanguard ETF classes use the underlying fund.
accessions = {
    'VOO': '0000036405-26-000473', 'QQQ': '0001067839-26-000030',
    'VTI': '0000036405-26-000480', 'VUG': '0000036405-26-000474',
    'VTV': '0000036405-26-000475', 'IVV': '0002071691-26-019760',
    'ITOT': '0002071691-26-019750', 'IWF': '0001004726-26-007047',
    'IJH': '0000940400-26-034996', 'IJR': '0000940400-26-035007',
    'VB': '0000036405-26-000472', 'VXF': '0000036405-26-000478',
    'SPY': '0001410368-26-089410',
}
archive = zipfile.ZipFile(sys.argv[1])
def read(table):
    with archive.open(table + '.tsv') as source:
        yield from csv.DictReader(io.TextIOWrapper(source, encoding='utf8', errors='replace'),
                                  delimiter='\t', quoting=csv.QUOTE_NONE)

dates = {r['ACCESSION_NUMBER']: r['REPORT_DATE'] for r in read('SUBMISSION')}
names = {r['ACCESSION_NUMBER']: r['SERIES_NAME'] for r in read('FUND_REPORTED_INFO')}
# This unit investment trust files without a named series. Verify the trust
# itself by SEC registrant ID before assigning a display name.
spy = next(r for r in read('REGISTRANT') if r['ACCESSION_NUMBER'] == accessions['SPY'])
if spy['CIK'] != '0000884394' or names[accessions['SPY']] != 'N/A':
    raise ValueError('Unexpected SPY registrant or series')
names[accessions['SPY']] = 'State Street SPDR S&P 500 ETF Trust'
holdings = {}
keys = {key.encode() for key in accessions.values()}
with archive.open('FUND_REPORTED_HOLDING.tsv') as source:
    headers = next(source).decode().strip().split('\t')
    for line in source:
        if line.partition(b'\t')[0] not in keys:
            continue
        row = dict(zip(headers, line.decode().strip('\r\n').split('\t')))
        if (row['PAYOFF_PROFILE'] == 'Long' and row['ASSET_CAT'] == 'EC'
                and Decimal(row['PERCENTAGE']) > 0):
            holdings[row['HOLDING_ID']] = row

# Use an exact ISIN when available, or a unique one-to-one crosswalk.
# Ambiguous or absent identifiers never match by issuer name.
identifiers = defaultdict(set)
with archive.open('IDENTIFIERS.tsv') as source:
    next(source)
    for line in source:
        fields = line.decode(errors='replace').split('\t')
        if fields[0] in holdings and re.fullmatch('[A-Z]{2}[A-Z0-9]{9}[0-9]', fields[2]):
            identifiers[fields[0]].add(fields[2])

crosswalk = defaultdict(set)
for key, row in holdings.items():
    code = row['ISSUER_CUSIP']
    if re.fullmatch('[A-Z0-9]{9}', code) and code != '000000000':
        crosswalk[code].update(identifiers[key])
labels = {}
funds = {}
for ticker, accession in accessions.items():
    assert dates[accession] == '30-JUN-2026'
    weights = defaultdict(Decimal)
    for key, row in holdings.items():
        if row['ACCESSION_NUMBER'] != accession:
            continue
        code = row['ISSUER_CUSIP']
        matches = identifiers[key] or crosswalk.get(code, set())
        identity = next(iter(matches)) if len(matches) == 1 else (
            code if code in crosswalk and not matches else None)
        if identity:
            labels.setdefault(identity, (len(labels)+1, row['ISSUER_NAME'].strip()))
        weights[labels[identity][0] if identity else 0] += Decimal(row['PERCENTAGE'])
    assert weights and sum(weights.values()) <= 100
    print(ticker, len(weights), round(sum(weights.values()) - weights[0], 4), round(weights[0], 5))
    funds[ticker] = dict(name=names[accession], accession=accession,
                         holdings=[[i, float(v)] for i, v in sorted(weights.items()) if v])
# Stable local integers keep the output compact without redistributing security identifiers.
result = dict(date='2026-06-30', labels=['']+[v[1] for v in labels.values()], funds=funds)
Path('funds.json').write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')) + '\n')
