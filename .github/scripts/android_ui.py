"""Small helper for the Android launch check: reads a uiautomator dump.

  python3 android_ui.py texts ui.xml            -> prints the visible texts and labels
  python3 android_ui.py find ui.xml TEXT        -> prints "x y" of the centre of the first match
  python3 android_ui.py find-class ui.xml CLASS -> same, by Android class name (e.g. CheckBox)
"""
import re
import sys
import xml.etree.ElementTree as ET


def nodes(path):
    return ET.parse(path).getroot().iter('node')


def centre(node):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds', '[0,0][0,0]')))
    return (x1 + x2) // 2, (y1 + y2) // 2


def main():
    cmd, path = sys.argv[1], sys.argv[2]
    if cmd == 'texts':
        seen = []
        for n in nodes(path):
            for value in (n.get('text', ''), n.get('content-desc', '')):
                value = value.strip()
                if value and value not in seen:
                    seen.append(value)
        print('\n'.join(seen[:80]))
        return
    target = sys.argv[3]
    for n in nodes(path):
        if cmd == 'find' and (target in n.get('text', '') or target in n.get('content-desc', '')):
            print(*centre(n))
            return
        if cmd == 'find-class' and n.get('class', '').endswith(target):
            print(*centre(n))
            return
    sys.exit(1)


if __name__ == '__main__':
    main()
