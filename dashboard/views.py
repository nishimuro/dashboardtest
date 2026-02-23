import csv
import json
import os
from collections import defaultdict
from django.shortcuts import render
from django.conf import settings


def dashboard(request):

    # ─── 歩留まりCSV読み込み ───
    csv_path = os.path.join(settings.BASE_DIR, 'data', 'yield_data.csv')

    dates = []
    processes = []
    data_map = defaultdict(dict)
    target_rate = 0.90

    with open(csv_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date = row['date']
            process = row['process']
            yield_rate = float(row['yield_rate'])
            if date not in dates:
                dates.append(date)
            if process not in processes:
                processes.append(process)
            data_map[process][date] = round(yield_rate * 100, 1)
            if 'target_rate' in row and row['target_rate']:
                target_rate = float(row['target_rate'])

    # ─── 棒グラフ用 ───
    colors = [
        ('rgba(56, 189, 248, 0.85)', 'rgba(56, 189, 248, 1)'),
        ('rgba(52, 211, 153, 0.85)', 'rgba(52, 211, 153, 1)'),
        ('rgba(251, 191, 36, 0.85)', 'rgba(251, 191, 36, 1)'),
        ('rgba(248, 113, 113, 0.85)', 'rgba(248, 113, 113, 1)'),
        ('rgba(167, 139, 250, 0.85)', 'rgba(167, 139, 250, 1)'),
    ]
    bar_datasets = []
    for i, process in enumerate(processes):
        color_bg, color_border = colors[i % len(colors)]
        bar_datasets.append({
            'label': process,
            'data': [data_map[process].get(d, None) for d in dates],
            'backgroundColor': color_bg,
            'borderColor': color_border,
            'borderWidth': 2,
            'borderRadius': 4,
        })

    # ─── 折れ線グラフ用 ───
    line_colors = [c[1] for c in colors]
    line_datasets = []
    for i, process in enumerate(processes):
        line_datasets.append({
            'label': process,
            'data': [data_map[process].get(d, None) for d in dates],
            'borderColor': line_colors[i % len(line_colors)],
            'backgroundColor': 'transparent',
            'borderWidth': 2,
            'pointRadius': 4,
            'pointHoverRadius': 6,
            'tension': 0.3,
        })

    # ─── ポーラーチャート用 ───
    latest_date = dates[-1] if dates else None
    polar_labels, polar_data, polar_colors = [], [], []
    base_colors = [
        'rgba(56, 189, 248, 0.75)',
        'rgba(52, 211, 153, 0.75)',
        'rgba(251, 191, 36, 0.75)',
        'rgba(248, 113, 113, 0.75)',
        'rgba(167, 139, 250, 0.75)',
    ]
    for i, process in enumerate(processes):
        rate = data_map[process].get(latest_date, 0)
        achievement = round((rate / (target_rate * 100)) * 100, 1)
        polar_labels.append(process)
        polar_data.append(achievement)
        polar_colors.append(base_colors[i % len(base_colors)])

    # ─── バブルチャート用 ───
    measures_path = os.path.join(settings.BASE_DIR, 'data', 'measures.csv')
    date_index = {d: i for i, d in enumerate(dates)}
    process_index = {p: i for i, p in enumerate(processes)}
    bubble_points_pos, bubble_points_neg = [], []

    with open(measures_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date = row['date']
            process = row['process']
            measure = row['measure']
            y_before = float(row['yield_before'])
            y_after = float(row['yield_after'])
            diff = round(y_after - y_before, 1)
            x = date_index.get(date)
            y = process_index.get(process)
            if x is None or y is None:
                continue
            r = max(abs(diff) * 1.5, 6)
            point = {
                'x': x, 'y': y, 'r': r,
                '_measure': measure, '_diff': diff,
                '_date': date, '_process': process,
                '_before': y_before, '_after': y_after,
            }
            if diff >= 0:
                bubble_points_pos.append(point)
            else:
                bubble_points_neg.append(point)

    bubble_datasets = []
    if bubble_points_pos:
        bubble_datasets.append({
            'label': '効果あり（歩留まり向上）',
            'data': bubble_points_pos,
            'backgroundColor': 'rgba(56, 189, 248, 0.6)',
            'borderColor': 'rgba(56, 189, 248, 1)',
            'borderWidth': 1.5,
        })
    if bubble_points_neg:
        bubble_datasets.append({
            'label': '効果なし（歩留まり低下）',
            'data': bubble_points_neg,
            'backgroundColor': 'rgba(248, 113, 113, 0.6)',
            'borderColor': 'rgba(248, 113, 113, 1)',
            'borderWidth': 1.5,
        })

    # ─── イベントタイムライン用 ───
    events_path = os.path.join(settings.BASE_DIR, 'data', 'events.csv')
    # { date: [ {category, title, detail}, ... ] }
    events_by_date = defaultdict(list)

    category_colors = {
        '設備': {'bg': 'rgba(251,191,36,0.15)',  'border': 'rgba(251,191,36,0.8)',  'text': '#fbbf24'},
        '品質': {'bg': 'rgba(52,211,153,0.15)',  'border': 'rgba(52,211,153,0.8)',  'text': '#34d399'},
        '生産': {'bg': 'rgba(167,139,250,0.15)', 'border': 'rgba(167,139,250,0.8)', 'text': '#a78bfa'},
        'その他': {'bg': 'rgba(125,133,144,0.15)', 'border': 'rgba(125,133,144,0.8)', 'text': '#7d8590'},
    }

    with open(events_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date = row['date']
            category = row['category']
            color = category_colors.get(category, category_colors['その他'])
            events_by_date[date].append({
                'category': category,
                'title': row['title'],
                'detail': row['detail'],
                'color': color,
            })

    # dates順に並べたイベントリスト（タイムライン描画用）
    timeline = [
        {'date': d, 'events': events_by_date.get(d, [])}
        for d in dates
    ]

    target_data = [round(target_rate * 100, 1)] * len(dates)

    context = {
        'dates_json':           json.dumps(dates),
        'bar_datasets_json':    json.dumps(bar_datasets),
        'line_datasets_json':   json.dumps(line_datasets),
        'polar_labels_json':    json.dumps(polar_labels),
        'polar_data_json':      json.dumps(polar_data),
        'polar_colors_json':    json.dumps(polar_colors),
        'bubble_datasets_json': json.dumps(bubble_datasets),
        'processes_json':       json.dumps(processes),
        'target_data_json':     json.dumps(target_data),
        'target_rate':          round(target_rate * 100, 1),
        'latest_date':          dates[-1] if dates else '-',
        'timeline':             timeline,
        'latest_yields': [
            {
                'process': p,
                'rate': data_map[p].get(dates[-1], 0) if dates else 0,
                'target': round(target_rate * 100, 1),
            }
            for p in processes
        ] if dates else [],
        'sidebar_links': settings.SIDEBAR_LINKS,
    }

    return render(request, 'dashboard/index.html', context)


def yield_api(request):
    """
    日付範囲フィルター用APIエンドポイント
    GET /api/yield/?start=2025-01-06&end=2025-01-10
    → JSONを返す（ページリロードなし）
    """
    from django.http import JsonResponse

    start = request.GET.get('start', '')
    end   = request.GET.get('end', '')

    csv_path = os.path.join(settings.BASE_DIR, 'data', 'yield_data.csv')

    dates = []
    processes = []
    data_map = defaultdict(dict)
    target_rate = 0.90

    with open(csv_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date = row['date']
            # 日付範囲フィルタリング
            if start and date < start:
                continue
            if end and date > end:
                continue
            process    = row['process']
            yield_rate = float(row['yield_rate'])
            if date not in dates:
                dates.append(date)
            if process not in processes:
                processes.append(process)
            data_map[process][date] = round(yield_rate * 100, 1)
            if 'target_rate' in row and row['target_rate']:
                target_rate = float(row['target_rate'])

    # 棒・折れ線用
    colors = [
        ('rgba(56,189,248,0.85)', 'rgba(56,189,248,1)'),
        ('rgba(52,211,153,0.85)', 'rgba(52,211,153,1)'),
        ('rgba(251,191,36,0.85)', 'rgba(251,191,36,1)'),
        ('rgba(248,113,113,0.85)','rgba(248,113,113,1)'),
        ('rgba(167,139,250,0.85)','rgba(167,139,250,1)'),
    ]
    bar_datasets = []
    line_datasets = []
    for i, process in enumerate(processes):
        bg, border = colors[i % len(colors)]
        bar_datasets.append({
            'label': process,
            'data': [data_map[process].get(d, None) for d in dates],
            'backgroundColor': bg, 'borderColor': border,
            'borderWidth': 2, 'borderRadius': 4,
        })
        line_datasets.append({
            'label': process,
            'data': [data_map[process].get(d, None) for d in dates],
            'borderColor': border, 'backgroundColor': 'transparent',
            'borderWidth': 2, 'pointRadius': 4, 'pointHoverRadius': 6, 'tension': 0.3,
        })

    # ポーラー用
    latest_date = dates[-1] if dates else None
    base_colors = [
        'rgba(56,189,248,0.75)', 'rgba(52,211,153,0.75)',
        'rgba(251,191,36,0.75)', 'rgba(248,113,113,0.75)', 'rgba(167,139,250,0.75)',
    ]
    polar_labels, polar_data, polar_colors = [], [], []
    for i, process in enumerate(processes):
        rate = data_map[process].get(latest_date, 0)
        polar_labels.append(process)
        polar_data.append(round((rate / (target_rate * 100)) * 100, 1))
        polar_colors.append(base_colors[i % len(base_colors)])

    # バブル用
    measures_path = os.path.join(settings.BASE_DIR, 'data', 'measures.csv')
    date_index    = {d: i for i, d in enumerate(dates)}
    process_index = {p: i for i, p in enumerate(processes)}
    bubble_pos, bubble_neg = [], []

    with open(measures_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date = row['date']
            if start and date < start: continue
            if end   and date > end:   continue
            x = date_index.get(date)
            y = process_index.get(row['process'])
            if x is None or y is None: continue
            y_before = float(row['yield_before'])
            y_after  = float(row['yield_after'])
            diff = round(y_after - y_before, 1)
            pt = {
                'x': x, 'y': y, 'r': max(abs(diff) * 1.5, 6),
                '_measure': row['measure'], '_diff': diff,
                '_date': date, '_process': row['process'],
                '_before': y_before, '_after': y_after,
            }
            (bubble_pos if diff >= 0 else bubble_neg).append(pt)

    bubble_datasets = []
    if bubble_pos:
        bubble_datasets.append({
            'label': '効果あり（歩留まり向上）', 'data': bubble_pos,
            'backgroundColor': 'rgba(56,189,248,0.6)',
            'borderColor': 'rgba(56,189,248,1)', 'borderWidth': 1.5,
        })
    if bubble_neg:
        bubble_datasets.append({
            'label': '効果なし（歩留まり低下）', 'data': bubble_neg,
            'backgroundColor': 'rgba(248,113,113,0.6)',
            'borderColor': 'rgba(248,113,113,1)', 'borderWidth': 1.5,
        })

    # イベント
    events_path = os.path.join(settings.BASE_DIR, 'data', 'events.csv')
    category_colors = {
        '設備':  {'bg': 'rgba(251,191,36,0.15)',  'border': 'rgba(251,191,36,0.8)',  'text': '#fbbf24'},
        '品質':  {'bg': 'rgba(52,211,153,0.15)',  'border': 'rgba(52,211,153,0.8)',  'text': '#34d399'},
        '生産':  {'bg': 'rgba(167,139,250,0.15)', 'border': 'rgba(167,139,250,0.8)', 'text': '#a78bfa'},
        'その他':{'bg': 'rgba(125,133,144,0.15)', 'border': 'rgba(125,133,144,0.8)', 'text': '#7d8590'},
    }
    events_by_date = defaultdict(list)
    with open(events_path, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            date = row['date']
            if start and date < start: continue
            if end   and date > end:   continue
            color = category_colors.get(row['category'], category_colors['その他'])
            events_by_date[date].append({
                'category': row['category'],
                'title': row['title'],
                'detail': row['detail'],
                'color': color,
            })

    timeline = [{'date': d, 'events': events_by_date.get(d, [])} for d in dates]
    target_data = [round(target_rate * 100, 1)] * len(dates)

    return JsonResponse({
        'dates':           dates,
        'bar_datasets':    bar_datasets,
        'line_datasets':   line_datasets,
        'polar_labels':    polar_labels,
        'polar_data':      polar_data,
        'polar_colors':    polar_colors,
        'bubble_datasets': bubble_datasets,
        'processes':       processes,
        'target_data':     target_data,
        'target_rate':     round(target_rate * 100, 1),
        'timeline':        timeline,
    })