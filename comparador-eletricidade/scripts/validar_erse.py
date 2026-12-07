#!/usr/bin/env python3
"""Compara a fatura anual que o comparador calcula para cada oferta com o total do simulador da ERSE.

Serve para apanhar erros de metodologia (IVA nos descontos, reembolsos, servicos, etc.) em todas as ofertas,
nao so no mercado regulado. Para cada caso (potencia, kWh por ano, com ou sem descontos de novo cliente)
pede ao simulador da ERSE a tarifa simples e compara com a nossa formula (a mesma do comparador-eletricidade.js),
sem a taxa da DGEG, que a ERSE nao conta.

Uso: python3 scripts/validar_erse.py [--tol 0.05]
Imprime as ofertas com diferenca acima da tolerancia e termina com erro se houver alguma.
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atualizar_ofertas as A  # noqa: E402

RAIZ = A.RAIZ
POTS = [float(p.replace(",", ".")) for p in A.POTS]


def preco(o, k, i, j):
    """Preco j (0 = termo fixo, 1.. = energia) da opcao k para a potencia i, no formato compacto."""
    v = o[k][j]
    return v[i] if isinstance(v, list) else v


def nossa(P, o, i, kwh, novo):
    """Porta de calcOpcao() do comparador-eletricidade.js para a tarifa simples, sem DGEG."""
    if "s" not in o or not preco(o, "s", i, 0):
        return None
    pot = POTS[i]
    tf_dia, e = preco(o, "s", i, 0), preco(o, "s", i, 1)
    tar_dia = P["TAR_POT"][i] if i < len(P["TAR_POT"]) else 0
    cav = 0 if kwh < P["CAV_MIN_KWH"] else P["CAV"]
    lim = P["KWH_IVA6"] * 365 / 30
    sh6 = min(1, lim / kwh) if pot <= 6.9 and kwh > 0 else 0
    iva_e = sh6 * 1.06 + (1 - sh6) * 1.23
    en = e * kwh
    tf, tar = tf_dia * 365, tar_dia * 365
    tf_iva = tar * 1.06 + (tf - tar) * 1.23 if pot <= 3.45 else tf * 1.23

    def desc(a):
        # parte fixa ja com IVA (a ERSE mostra-a a dividir por 1,23); a % da energia aplica-se a energia mais o IEC
        return a[0] + a[1] * tf * 1.23 + (a[2] * (en + kwh * P["IEC"]) + a[3] * kwh) * iva_e if a else 0

    reemb = desc(o.get("r"))
    d_novo = desc(o.get("d")) if novo else 0
    serv = o.get("cs") or 0
    total = en * iva_e + tf_iva + kwh * P["IEC"] * 1.23 + cav * 12 * 1.06 + serv - reemb - d_novo
    return {"total": total, "reemb": reemb, "dNovo": d_novo, "serv": serv, "en": en, "tf": tf, "ivaE": iva_e}


def extra_erse_iec(P, o, kwh, iva_e):
    """Desconto a mais que a ERSE da quando o reembolso em EUR/kWh cobre o IEC inteiro (0 nas outras ofertas).

    Divergencia conhecida: na Tarifa Aniversario da Endesa (12.a fatura gratis) a coluna ReembW_ELE traz 0,001EUR/kWh, o IEC
    inteiro de um ano. A ERSE conta esse valor duas vezes, uma delas sem IVA, e nao aplica a % da energia ao IEC. Nos contamos
    uma vez, o que fica mais perto da fatura real (cerca de 1/12 do ano). Aqui somamos a diferenca para continuar a validar
    o resto do calculo destas ofertas.
    """
    r = o.get("r")
    if not r or r[3] < P["IEC"]:
        return 0
    return r[3] * kwh - r[2] * kwh * P["IEC"] * iva_e


def variantes(p, k):
    """Corpos do pedido ao simulador: o da calibracao e um com os filtros de oferta invertidos."""
    import inspect, re
    base = re.search(r'corpo = \((.*?)\)\n', inspect.getsource(A.simular), re.S)
    corpo_a = eval("(" + base.group(1) + ")", {"p": p, "k": k, "social": False, "fam": False})
    trocas = {"filtro_ServicosAdicionais=0": "filtro_ServicosAdicionais=1",
              "filtro_SemRestricoesAdicionais=1": "filtro_SemRestricoesAdicionais=0", "filtro_SemReembolsos=1": "filtro_SemReembolsos=0",
              "filtro_Fidelizacao=1": "filtro_Fidelizacao=0"}
    # filtro_SemReembolsos e filtro_NovosClientes ficam a 1: com 0 o simulador devolve os precos sem contar esses descontos
    corpo_b = corpo_a
    for a, b in trocas.items():
        corpo_b = corpo_b.replace(a, b)
    return [corpo_a, corpo_b]


def pedir(corpo):
    import urllib.request
    req = urllib.request.Request(A.SIM, data=corpo.encode(), headers={**A.UA, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read().decode("utf-8-sig"))


def main():
    tol = float(sys.argv[sys.argv.index("--tol") + 1]) if "--tol" in sys.argv else 0.05
    with open(A.OUT, encoding="utf-8") as f:
        dados = json.load(f)
    P = dados["params"]
    ofertas = {o["id"]: o for o in dados["ofertas"] if o["f"][3] == "0" and "s" in o}
    casos = [(2, 1900), (5, 5000), (3, 3000), (0, 1000)]
    problemas, vistos, com_novo, conhecidas, conhecidas_iec, com_reemb = [], 0, 0, 0, 0, 0
    for i, kwh in casos:
        # O simulador da ERSE so devolve as ofertas que passam nos filtros do pedido. Pedimos com os filtros
        # da calibracao e com todos os filtros invertidos, e juntamos as duas respostas.
        res, ids = [], set()
        for corpo in variantes(i, kwh):
            jj = pedir(corpo)
            for r in jj.get("Resultados") or []:
                chave = (r["Oferta"][0].get("CodOferta"), str(r["Oferta"][0].get("TipoContagem")))
                if chave not in ids:
                    ids.add(chave)
                    res.append(r)
        print(f"caso {POTS[i]} kVA, {kwh} kWh: {len(res)} resultados do simulador")
        if not res:
            sys.exit("simulador sem resultados")
        if vistos == 0:
            print("campos do resultado:", sorted(res[0].keys()))
            print("campos da oferta:", sorted(res[0]["Oferta"][0].keys()))
        for r in res:
            of = r["Oferta"][0]
            cod = of.get("CodOferta")
            if str(of.get("TipoContagem")) != "1" or cod not in ofertas:
                continue
            o = ofertas[cod]
            if o.get("aj"):  # compara com os descontos como a ERSE os tem, antes dos nossos ajustes
                o = {**o, "r": o["aj"].get("r"), "d": o["aj"].get("d")}
            erse = float(r["PrecoTotal"])
            n0, n1 = nossa(P, o, i, kwh, False), nossa(P, o, i, kwh, True)
            if not n0:
                continue
            vistos += 1
            extra = extra_erse_iec(P, o, kwh, n0["ivaE"])
            if extra:
                conhecidas_iec += 1
                n0 = {**n0, "total": n0["total"] - extra}
                n1 = {**n1, "total": n1["total"] - extra}
            d0, d1 = n0["total"] - erse, n1["total"] - erse
            if o.get("cs") and o.get("r"):
                # Divergencia conhecida: nas ofertas com servicos obrigatorios o simulador da ERSE as vezes nao conta o
                # reembolso (ex.: saldo Iberdrola, saldo My Repsol), embora o CSV o tenha. Nos contamos sempre. Desde
                # dezembro de 2026 ha ofertas destas em que a ERSE ja o conta (ex.: Repsol Tarifa Santander), por isso
                # aceitam-se as duas leituras e fica a mais proxima do simulador.
                s0, s1 = d0 + n0["reemb"], d1 + n1["reemb"]
                if min(abs(s0), abs(s1)) < min(abs(d0), abs(d1)):
                    conhecidas += 1
                    n0 = {**n0, "total": n0["total"] + n0["reemb"]}
                    n1 = {**n1, "total": n1["total"] + n1["reemb"]}
                    d0, d1 = s0, s1
                else:
                    com_reemb += 1
            if o.get("d") and abs(d1) < abs(d0):
                com_novo += 1
            dif = d0 if abs(d0) <= abs(d1) else d1
            if abs(dif) > tol:
                problemas.append((i, kwh, cod, o["c"], o["n"][:40], round(erse, 2), round(n0["total"], 2), round(n1["total"], 2),
                                  {k: round(v, 2) for k, v in n1.items() if k in ("reemb", "dNovo", "serv", "en", "tf")},
                                  {k: o.get(k) for k in ("r", "d", "cs") if o.get(k)},
                                  {k: r.get(k) for k in r if k != "Oferta"}))
    print(f"ofertas com desconto de novo cliente em que a ERSE conta o desconto: {com_novo}")
    print(f"ofertas com servicos obrigatorios comparadas sem o reembolso (a ERSE nao o conta): {conhecidas}")
    print(f"ofertas com servicos obrigatorios em que a ERSE conta o reembolso: {com_reemb}")
    print(f"ofertas com reembolso igual ao IEC comparadas com a regra da ERSE (conta-o duas vezes): {conhecidas_iec}")
    print(f"{vistos} comparacoes, {len(problemas)} fora da tolerancia de {tol}€")
    for p in problemas:
        print(json.dumps(p, ensure_ascii=False))
    if problemas:
        sys.exit(1)


if __name__ == "__main__":
    main()
