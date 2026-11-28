# Number Baseball
# TI-84 Plus CE Python
# 3 unique digits, 0-9
from random import randrange


def secret():
    d = []
    while len(d) < 3:
        n = randrange(10)
        if n not in d:
            d.append(n)
    return d


def parse(s):
    if len(s) != 3:
        return None
    g = []
    for c in s:
        if c < "0" or c > "9":
            return None
        g.append(int(c))
    if g[0] == g[1] or g[0] == g[2] or g[1] == g[2]:
        return None
    return g


def score(a, g):
    s = 0
    b = 0
    for i in range(3):
        if g[i] == a[i]:
            s += 1
        elif g[i] in a:
            b += 1
    return s, b


def show(a):
    return str(a[0]) + str(a[1]) + str(a[2])


def play():
    a = secret()
    n = 0
    print("NUMBER BASEBALL")
    print("3 digits, no dup")
    print("q = give up")
    while True:
        raw = input("try: ")
        if raw == "q" or raw == "Q":
            print("ans: " + show(a))
            return
        g = parse(raw)
        if g is None:
            print("bad: 3 uniq 0-9")
            continue
        n += 1
        s, b = score(a, g)
        if s == 3:
            print("WIN in " + str(n) + "!")
            return
        if s == 0 and b == 0:
            print(str(n) + ": -")
        else:
            print(str(n) + ": " + str(s) + "S " + str(b) + "B")


def main():
    while True:
        play()
        again = input("again? 1/0: ")
        if again != "1":
            print("bye")
            return


main()
