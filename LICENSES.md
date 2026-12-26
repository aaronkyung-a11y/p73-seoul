# 자료 출처와 사용 조건

## 지도와 지형

- `data/city.txt`, `data/landmarks.json`, `data/mask.webp`, `data/field.json`, `data/field.webp`: Overture Maps Foundation과 © OpenStreetMap contributors의 건물·도로·물길 자료를 가공했습니다. 이 파생 데이터는 [Open Database License(ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/)에 따라 쓸 수 있습니다.
- 일부 건물 외곽: Qian Shi 외, *A first high-quality vector data of buildings in East Asian countries based on a comprehensive large-scale mapping framework* (2023), [doi:10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 좌표를 바꾸고 다른 자료와 합쳤습니다.
- 건물 높이는 273,289동 가운데 32,882동만 기록된 값이고, 나머지는 추정한 값입니다. 길을 따라 24,485동을 추정해 넣었습니다.
- `data/sat_near.jpg`, `data/sat_far.jpg`, `data/field_sat.jpg`: Contains modified Copernicus Sentinel data 2026 (Sentinel-2).
- 지형: Terrain Tiles(Mapzen). SRTM 등 여러 공개 자료를 합친 것입니다.

## 음악

Kevin MacLeod (incompetech.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 반복 구간을 잘라 썼습니다.

- Take the Lead, Exhilarate, Neolith, Metalmania, Ready Aim Fire
- Burn The World Waltz (기타 Alexander Nakarada)

## 효과음

Freesound의 CC0 공개 녹음을 섞어 만들었습니다.

## 프로그램과 글꼴

- `js/three.min.js`: [three.js](https://threejs.org) (필요한 부분만 묶고, 직접 쓴 셰이더가 앞뒷면과 투명 여부로 나뉘어 번역되지 않게 두 곳을 고침), MIT License, © three.js authors
- `js/earcut.min.js`: [earcut](https://github.com/mapbox/earcut), ISC License, © Mapbox
- 글꼴: Black Han Sans, IBM Plex Sans KR (SIL Open Font License 1.1), Google Fonts에서 불러옵니다.

### three.js (MIT)

```
Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### earcut (ISC)

```
Copyright (c) 2024, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```
