"""Hace public/descargas/plantilla-articulos-nuvoor.xlsx (la plantilla bonita de Importar artículos).
Correr:  python3 tests/importar-articulos/hacer-plantilla.py   (necesita openpyxl y Pillow)
La plantilla es estática porque el lector de Excel de la página (SheetJS) no escribe colores."""
import os, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.drawing.image import Image as XLImage
from openpyxl.comments import Comment

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, "public", "descargas", "plantilla-articulos-nuvoor.xlsx")

INDIGO, CIELO, TINTA, LIMA = "4458A4", "62C1F3", "0C1220", "C5F04A"
GRIS, GRIS_TXT, RAYA, LINEA, FONDO = "F4F6FB", "6B7487", "F6F8FD", "DCE3F0", "FFFFFF"
LETRA = "Calibri"
f = lambda c: PatternFill("solid", start_color=c, end_color=c)
lado = Side(style="thin", color=LINEA)
caja = Border(left=lado, right=lado, top=lado, bottom=lado)
FILAS = 400  # renglones listos para llenar

COLS = [  # (encabezado, ancho, ayuda, tipo)
    ("Artículo *", 44, "Escribe el nombre como lo vendes. Si ya existe en Nuvoor con el mismo nombre, se actualiza; si no, se agrega.", "texto"),
    ("Categoría", 18, "Textil, Tazas, Gorras… Escoge de la lista o escribe la tuya.", "cat"),
    ("Costo de producción", 15, "Lo que te cuesta hacerlo o comprarlo, sin el signo de pesos.", "dinero"),
    ("Precio al público", 15, "Lo que cobras por pieza, sin el signo de pesos.", "dinero"),
    ("Margen (se calcula solo)", 13, "No escribas aquí: se calcula con el costo y el precio. No se importa.", "margen"),
    ("SKU / clave", 14, "Tu clave interna. Opcional.", "texto"),
    ("Código de barras", 17, "Los números de la etiqueta. Opcional.", "codigo"),
    ("Clave SAT", 12, "8 números, para facturar. Opcional.", "codigo"),
    ("Lleva tallas", 11, "Escoge Sí o No.", "sino"),
    ("Lleva colores", 11, "Escoge Sí o No.", "sino"),
    ("Colores", 24, "Sepáralos con coma: Blanco, Negro, Rojo", "texto"),
    ("Existencia", 11, "Cuántas tienes hoy. Opcional.", "numero"),
    ("Mínimo", 10, "Cuando bajes de aquí, Nuvoor te avisa. Opcional.", "numero"),
]
N = len(COLS)
ULT = chr(64 + N)
ENC = 6           # renglón de encabezados
INI = ENC + 1     # primer renglón para llenar

wb = Workbook()
ws = wb.active
ws.title = "Artículos"
ws.sheet_view.showGridLines = False
ws.sheet_view.zoomScale = 110

# --- Banda de marca (renglones 1 a 4) ---
for r in range(1, ENC):
    for c in range(1, N + 1):
        ws.cell(r, c).fill = f(FONDO)
ws.row_dimensions[1].height = 14
ws.row_dimensions[2].height = 34
ws.row_dimensions[3].height = 20
ws.row_dimensions[4].height = 6
ws.row_dimensions[5].height = 26
logo = os.path.join(RAIZ, "public", "marca", "n-64.png")
if os.path.exists(logo):
    img = XLImage(logo); img.width = img.height = 44
    ws.add_image(img, "A2")
ws["A2"] = "\u2003\u2003Plantilla de artículos"
ws["A2"].font = Font(name=LETRA, size=20, bold=True, color=TINTA)
ws["A2"].alignment = Alignment(vertical="center")
ws["A3"] = "\u2003\u2003\u2003\u2003Nuvoor Imprenta · un artículo por renglón"
ws["A3"].font = Font(name=LETRA, size=11, color=GRIS_TXT)
ws["A3"].alignment = Alignment(vertical="top")
ws.cell(2, N - 3, "Se cruza por nombre").font = Font(name=LETRA, size=10, bold=True, color=INDIGO)
ws.cell(3, N - 3, "Si ya existe, se actualiza. Si no, se agrega. Nada se borra.").font = Font(name=LETRA, size=10, color=GRIS_TXT)
ws.cell(2, N - 3).alignment = Alignment(vertical="bottom")
# franja de color índigo → cielo (renglón 4)
for c in range(1, N + 1):
    t = (c - 1) / (N - 1)
    a = tuple(int(INDIGO[i:i + 2], 16) for i in (0, 2, 4)); b = tuple(int(CIELO[i:i + 2], 16) for i in (0, 2, 4))
    col = "".join(f"{round(a[i] + (b[i] - a[i]) * t):02X}" for i in range(3))
    ws.cell(4, c).fill = f(col)
# leyenda (renglón 5)
ws["A5"] = "  * Obligatorio      ▌Gris = se calcula solo      Toca un encabezado para ver qué poner. Las instrucciones están en la hoja «Cómo llenarla»."
ws["A5"].font = Font(name=LETRA, size=9.5, color=GRIS_TXT, italic=True)
ws["A5"].alignment = Alignment(vertical="center")

# --- Encabezados ---
ws.row_dimensions[ENC].height = 36
for i, (t, ancho, ayuda, tipo) in enumerate(COLS, start=1):
    c = ws.cell(ENC, i, t)
    obligatorio = t.endswith("*")
    c.fill = f(TINTA if obligatorio else ("8B95A8" if tipo == "margen" else INDIGO))
    c.font = Font(name=LETRA, size=10.5, bold=True, color=LIMA if obligatorio else "FFFFFF")
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    c.border = Border(left=Side(style="thin", color="FFFFFF"), right=Side(style="thin", color="FFFFFF"))
    c.comment = Comment(ayuda, "Nuvoor", width=220, height=70)
    ws.column_dimensions[chr(64 + i)].width = ancho

# --- Renglones para llenar ---
for r in range(INI, INI + FILAS):
    ws.row_dimensions[r].height = 20
    raya = (r - INI) % 2 == 1
    for i, (t, ancho, ayuda, tipo) in enumerate(COLS, start=1):
        c = ws.cell(r, i)
        c.border = caja
        c.font = Font(name=LETRA, size=10.5, color=TINTA)
        c.fill = f(GRIS if tipo == "margen" else (RAYA if raya else "FFFFFF"))
        if tipo == "dinero":
            c.number_format = '"$"#,##0.00'; c.alignment = Alignment(horizontal="right")
        elif tipo == "margen":
            col_c, col_d = "C", "D"
            c.value = f'=IF(AND(ISNUMBER({col_c}{r}),ISNUMBER({col_d}{r}),{col_d}{r}>0),({col_d}{r}-{col_c}{r})/{col_d}{r},"")'
            c.number_format = '0%'; c.font = Font(name=LETRA, size=10, color=GRIS_TXT); c.alignment = Alignment(horizontal="center")
        elif tipo == "codigo":
            c.number_format = "@"
        elif tipo == "sino":
            c.alignment = Alignment(horizontal="center")
        elif tipo == "numero":
            c.number_format = "#,##0.##"; c.alignment = Alignment(horizontal="right")

ws.freeze_panes = ws.cell(INI, 2)
ws.auto_filter.ref = f"A{ENC}:{ULT}{INI + FILAS - 1}"
fin = INI + FILAS - 1

# --- Listas y validaciones ---
lis = wb.create_sheet("Listas")
cats = ["Textil", "Tazas y termos", "Gorras", "Papelería", "Lonas y viniles", "Sublimación", "Serigrafía", "Bordado", "Promocionales", "Otros"]
lis["A1"] = "Categorías"; lis["B1"] = "Sí/No"
for k, v in enumerate(cats, start=2): lis.cell(k, 1, v)
lis["B2"] = "Sí"; lis["B3"] = "No"
lis.sheet_state = "hidden"

def dv(**kw):
    d = DataValidation(**kw); ws.add_data_validation(d); return d
d = dv(type="list", formula1=f"=Listas!$A$2:$A${len(cats) + 1}", allow_blank=True, showErrorMessage=False,
       promptTitle="Categoría", prompt="Escoge de la lista o escribe la tuya.")
d.add(f"B{INI}:B{fin}")
for col in ("I", "J"):
    d = dv(type="list", formula1="=Listas!$B$2:$B$3", allow_blank=True, showErrorMessage=True,
           errorTitle="Sí o No", error="Escoge Sí o No de la lista.", promptTitle="Sí o No", prompt="Escoge Sí o No.")
    d.add(f"{col}{INI}:{col}{fin}")
for col, titulo in (("C", "Costo"), ("D", "Precio")):
    d = dv(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True, showErrorMessage=True,
           errorTitle=titulo, error="Escribe sólo el número, sin $ ni letras. Ejemplo: 85.50",
           promptTitle=titulo, prompt="Sólo el número, sin signo de pesos.")
    d.add(f"{col}{INI}:{col}{fin}")
for col in ("L", "M"):
    d = dv(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True, showErrorMessage=True,
           errorTitle="Cantidad", error="Escribe un número igual o mayor a cero.")
    d.add(f"{col}{INI}:{col}{fin}")
d = dv(type="textLength", operator="equal", formula1="8", allow_blank=True, showErrorMessage=True,
       errorTitle="Clave SAT", error="La clave SAT lleva 8 números. Déjala vacía si no la sabes.")
d.add(f"H{INI}:H{fin}")
d = dv(type="custom", formula1=f'=LEN(TRIM(A{INI}))>0', allow_blank=True, showErrorMessage=False,
       promptTitle="Nombre del artículo", prompt=COLS[0][2])
d.add(f"A{INI}:A{fin}")

# --- Avisos de color: precio menor al costo, nombre repetido ---
rojo = PatternFill("solid", start_color="FDE2E1", end_color="FDE2E1")
ws.conditional_formatting.add(f"D{INI}:D{fin}", FormulaRule(formula=[f'AND(ISNUMBER(C{INI}),ISNUMBER(D{INI}),D{INI}<C{INI})'],
                              fill=rojo, font=Font(color="B42318", bold=True)))
ws.conditional_formatting.add(f"A{INI}:A{fin}", FormulaRule(formula=[f'AND(LEN(A{INI})>0,COUNTIF($A${INI}:$A${fin},A{INI})>1)'],
                              fill=PatternFill("solid", start_color="FBEFD7", end_color="FBEFD7"), font=Font(color="96600A")))

ws.page_setup.orientation = "landscape"; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.print_title_rows = f"{ENC}:{ENC}"

# --- Hoja de instrucciones ---
g = wb.create_sheet("Cómo llenarla", 1)
g.sheet_view.showGridLines = False
g.column_dimensions["A"].width = 3
g.column_dimensions["B"].width = 26
g.column_dimensions["C"].width = 14
g.column_dimensions["D"].width = 58
g.column_dimensions["E"].width = 26
for r in range(1, 60):
    for c in range(1, 7): g.cell(r, c).fill = f(FONDO)
g.row_dimensions[2].height = 34
if os.path.exists(logo):
    img = XLImage(logo); img.width = img.height = 40
    g.add_image(img, "B2")
g["B2"] = "\u2003\u2003Cómo llenar la plantilla"
g["B2"].font = Font(name=LETRA, size=18, bold=True, color=TINTA)
g["B2"].alignment = Alignment(vertical="center")
for c in range(2, 6):
    t = (c - 2) / 3
    a = tuple(int(INDIGO[i:i + 2], 16) for i in (0, 2, 4)); b = tuple(int(CIELO[i:i + 2], 16) for i in (0, 2, 4))
    g.cell(3, c).fill = f("".join(f"{round(a[i] + (b[i] - a[i]) * t):02X}" for i in range(3)))
g.row_dimensions[3].height = 5

pasos = [("1", "Llena la hoja «Artículos», un artículo por renglón. Sólo el nombre es obligatorio."),
         ("2", "Guarda el archivo como Excel (.xlsx). También sirve .xls o .csv."),
         ("3", "En Nuvoor: Catálogo › Artículos › Importar de Excel, y súbelo. Antes de importar ves qué entra y qué cambia.")]
r = 5
for n, t in pasos:
    g.cell(r, 2, f"Paso {n}").font = Font(name=LETRA, size=11, bold=True, color=INDIGO)
    g.cell(r, 3, t).font = Font(name=LETRA, size=11, color=TINTA)
    g.merge_cells(start_row=r, start_column=3, end_row=r, end_column=5)
    g.row_dimensions[r].height = 22
    r += 1
r += 1
cajita = [("Se cruza por nombre.", "Si el artículo ya existe en Nuvoor con el mismo nombre, sólo se cambian las columnas que llenaste."),
          ("Nada se borra.", "Lo que no venga en el archivo se queda como está, con sus fotos y todo."),
          ("¿Ya tienes tu propia lista?", "No hace falta pasarla a esta plantilla: súbela tal cual y Nuvoor acomoda sus columnas. Tú las revisas antes de importar.")]
for a, b in cajita:
    g.cell(r, 2, a).font = Font(name=LETRA, size=11, bold=True, color=TINTA)
    g.cell(r, 3, b).font = Font(name=LETRA, size=11, color=TINTA)
    g.cell(r, 3).alignment = Alignment(wrap_text=True, vertical="top")
    g.cell(r, 2).alignment = Alignment(vertical="top")
    for c in range(2, 6): g.cell(r, c).fill = f("EEF7E0" if a.startswith("¿") else "EEF2FA")
    g.merge_cells(start_row=r, start_column=3, end_row=r, end_column=5)
    g.row_dimensions[r].height = 32
    r += 1
r += 1
for i, t in enumerate(["Columna", "¿Obligatoria?", "Qué poner", "Ejemplo"], start=2):
    c = g.cell(r, i, t); c.fill = f(INDIGO); c.font = Font(name=LETRA, size=10.5, bold=True, color="FFFFFF")
    c.alignment = Alignment(vertical="center", indent=1)
g.row_dimensions[r].height = 24
r += 1
ejemplos = ["Playera cuello redondo — blanca", "Textil", "65", "104", "", "PLY-BL-01", "7501234567890", "53103000", "Sí", "Sí",
            "Blanco, Negro, Rojo", "48", "12"]
for k, (t, ancho, ayuda, tipo) in enumerate(COLS):
    filas = [t.replace(" *", ""), "Sí" if t.endswith("*") else "No", ayuda, ejemplos[k] or "—"]
    for i, v in enumerate(filas, start=2):
        c = g.cell(r, i, v)
        c.font = Font(name=LETRA, size=10.5, color=TINTA, bold=(i == 2))
        c.alignment = Alignment(wrap_text=True, vertical="center", indent=1)
        c.fill = f(RAYA if k % 2 else "FFFFFF"); c.border = Border(bottom=lado)
    g.row_dimensions[r].height = 30
    r += 1
r += 1
g.cell(r, 2, "Hecho en Morelia · nuvoor.mx").font = Font(name=LETRA, size=9.5, color=GRIS_TXT, italic=True)

g.page_setup.orientation = "portrait"; g.page_setup.fitToWidth = 1; g.page_setup.fitToHeight = 0
g.sheet_properties.pageSetUpPr.fitToPage = True
wb.active = 0
props = wb.properties
props.creator = "Nuvoor"; props.title = "Plantilla de artículos · Nuvoor Imprenta"; props.lastModifiedBy = "Nuvoor"
os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
wb.save(SALIDA)
print("ok", SALIDA)
