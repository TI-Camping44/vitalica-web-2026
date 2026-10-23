# Recorre el .gs caracter por caracter y avisa si quedo una cadena sin cerrar
# o un parentesis/llave/corchete desbalanceado. Existe porque al generar el
# archivo se colo un salto de linea de verdad adentro de unas comillas y Apps
# Script lo rechazo entero.
#
# Entiende comentarios (// y /* */), cadenas (', ", `) y expresiones
# regulares: sin esto ultimo, los parentesis de adentro de una /regex/
# desbalancean la cuenta y reporta errores que no existen.
import io
import sys

BARRA = chr(92)   # la barra invertida, escrita asi para que no se pierda

p = sys.argv[1] if len(sys.argv) > 1 else r'C:\Users\NB-C44\Downloads\WEB VITALICA\herramientas\puente-odoo.gs'
s = io.open(p, encoding='utf-8').read()

i, n, linea = 0, len(s), 1
pila, errores = [], []
PAREJAS = {')': '(', '}': '{', ']': '['}
ultimo = ''       # ultimo caracter con significado que vimos
palabra = ''      # ultima palabra (para reconocer "return /regex/")

while i < n:
    c = s[i]

    if c == '\n':
        linea += 1; i += 1; continue
    if c in ' \t\r':
        i += 1; continue

    if c == '/' and i + 1 < n and s[i+1] == '/':
        while i < n and s[i] != '\n':
            i += 1
        continue

    if c == '/' and i + 1 < n and s[i+1] == '*':
        i += 2
        while i + 1 < n and not (s[i] == '*' and s[i+1] == '/'):
            if s[i] == '\n':
                linea += 1
            i += 1
        i += 2; continue

    # /regex/ — se reconoce por lo que viene antes
    if c == '/' and (ultimo in '(,=:[!&|?;{+' or ultimo == '' or palabra == 'return'):
        i += 1
        while i < n:
            if s[i] == BARRA:
                i += 2; continue
            if s[i] == '[':                     # clase: adentro la / no cierra
                i += 1
                while i < n and s[i] != ']':
                    if s[i] == BARRA:
                        i += 1
                    i += 1
                i += 1; continue
            if s[i] == '\n':
                break
            if s[i] == '/':
                i += 1; break
            i += 1
        while i < n and s[i].isalpha():         # banderas: g, i, m...
            i += 1
        ultimo = '/'; palabra = ''
        continue

    if c in ('"', "'", '`'):
        abre, abre_linea = c, linea
        i += 1
        cerrada = False
        while i < n:
            if s[i] == BARRA:
                i += 2; continue
            if s[i] == '\n':
                if abre != '`':
                    break
                linea += 1; i += 1; continue
            if s[i] == abre:
                cerrada = True; i += 1; break
            i += 1
        if not cerrada:
            errores.append('linea %d: cadena %s sin cerrar' % (abre_linea, abre))
        ultimo = abre; palabra = ''
        continue

    if c in '([{':
        pila.append((c, linea)); i += 1; ultimo = c; palabra = ''; continue

    if c in ')]}':
        if not pila:
            errores.append('linea %d: sobra %s' % (linea, c))
        elif pila[-1][0] != PAREJAS[c]:
            errores.append('linea %d: %s no cierra el %s de la linea %d'
                           % (linea, c, pila[-1][0], pila[-1][1]))
            pila.pop()
        else:
            pila.pop()
        i += 1; ultimo = c; palabra = ''; continue

    if c.isalnum() or c == '_':
        palabra += c
    else:
        palabra = ''
    ultimo = c
    i += 1

for a, l in pila:
    errores.append('linea %d: %s quedo sin cerrar' % (l, a))

if errores:
    print('PROBLEMAS:')
    for e in errores[:12]:
        print('  ' + e)
    sys.exit(1)
print('OK - cadenas cerradas y parentesis, llaves y corchetes balanceados.')
print('lineas: %d' % linea)
