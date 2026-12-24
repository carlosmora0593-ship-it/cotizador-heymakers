"""Hace los Excel de ejemplo (datos inventados) con formatos distintos para probar el importador.
Correr:  python3 tests/importar-articulos/hacer-ejemplos.py"""
import os, shutil
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
AQUI = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(AQUI, "ejemplos"); os.makedirs(D, exist_ok=True)

# 1) Lista de un proveedor: logo/dirección arriba, títulos de sección, precios como texto con $ y un TOTAL al final.
wb = Workbook(); ws = wb.active; ws.title = "Lista 2027"
ws["A1"] = "PROVEEDOR DE EJEMPLO S.A. DE C.V."; ws["A1"].font = Font(bold=True, size=14)
ws["A2"] = "Av. Siempre Viva 123, Morelia, Mich."
ws["A3"] = "LISTA DE PRECIOS VIGENTE ENERO 2027"
ws.append([])
ws.append(["Clave", "Descripción", "Unidad", "P. Compra", "P. Venta", "Existencias"])
for c in ws[5]: c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", start_color="333333")
filas = [("PLAYERAS",), ("PL-001", "Playera algodón cuello redondo blanca", "PZA", "$58.00", "$1,04.00".replace(",", ""), 120),
         ("PL-002", "Playera algodón cuello V negra", "PZA", "$62.50", "$110.00", 80),
         ("PL-003", "Playera dry fit deportiva", "PZA", 71, 129.9, 45),
         ("TAZAS",), ("TZ-11", "Taza blanca 11 oz para sublimar", "PZA", "$22.40", "$75.00", 300),
         ("TZ-15", "Taza blanca 15 oz para sublimar", "PZA", "$31.00", "$95.00", 140),
         ("TZ-MG", "Taza mágica negra 11 oz", "PZA", "$48.00", "$140.00", 60),
         ("GORRAS",), ("GR-TK", "Gorra trucker malla", "PZA", "$39.00", "$95.00", 200),
         ("GR-BB", "Gorra beisbolera gabardina", "PZA", "$45.00", "Consultar", 0),
         (), ("", "TOTAL", "", "", "", 945)]
for r in filas: ws.append(list(r))
ws.column_dimensions["B"].width = 42
wb.save(os.path.join(D, "1-proveedor-con-titulos.xlsx"))

# 2) Inventario con varias hojas; la buena es la segunda. Mismo modelo en varios colores y códigos de barras.
wb = Workbook(); r0 = wb.active; r0.title = "Resumen"
r0.append(["Resumen de inventario"]); r0.append(["Total piezas", 512]); r0.append(["Valor", 40210.5])
ws = wb.create_sheet("Inventario")
ws.append(["Código de barras", "Nombre del producto", "Color", "Costo unitario", "Precio menudeo", "Stock", "Stock mínimo", "Proveedor"])
datos = [(7501000000011, "Termo acero inoxidable 600 ml", "Plata", 88, 189, 24, 6, "Termos MX"),
         (7501000000028, "Termo acero inoxidable 600 ml", "Negro", 88, 189, 18, 6, "Termos MX"),
         (7501000000035, "Termo acero inoxidable 600 ml", "Blanco", 88, 189, 30, 6, "Termos MX"),
         (7501000000042, "Botella deportiva 750 ml", "Azul", 54, 129, 40, 10, "Termos MX"),
         (7501000000059, "Botella deportiva 750 ml", "Rosa", 54, 129, 35, 10, "Termos MX"),
         (7501000000066, "Cilindro sublimable 20 oz", "Blanco", 72.5, 165, 50, 12, "Sublima Plus"),
         (7501000000073, "Taza blanca 11 oz para sublimar", "Blanco", 24, 80, 90, 24, "Sublima Plus")]
for d in datos: ws.append(list(d))
wb.save(os.path.join(D, "2-inventario-varias-hojas.xlsx"))

# 3) CSV con punto y coma y decimales con coma (como lo guarda Excel en algunos equipos).
with open(os.path.join(D, "3-lista-sencilla.csv"), "w", encoding="utf-8-sig") as f:
    f.write("Producto;Departamento;Precio\n")
    f.write("Lona impresa 1x1 m;Gran formato;150,00\n")
    f.write("Vinil de corte por metro;Gran formato;95,50\n")
    f.write("Tarjetas de presentación 1000 pzas;Papelería;1.250,00\n")
    f.write("Volantes media carta 1000 pzas;Papelería;890,00\n")
    f.write("Sticker troquelado 5x5 cm (100);Papelería;180,00\n")

# 4) Sin encabezados: nombre, costo, precio.
wb = Workbook(); ws = wb.active; ws.title = "Hoja1"
for d in [("Llavero acrílico personalizado", 12.5, 45), ("Pin metálico 2.5 cm", 9.8, 35), ("Imán para refrigerador 5x7", 6.2, 25),
          ("Separador de libros", 3.1, 15), ("Mousepad sublimado", 28, 95)]:
    ws.append(list(d))
wb.save(os.path.join(D, "4-sin-encabezados.xlsx"))
print("ok", sorted(os.listdir(D)))
