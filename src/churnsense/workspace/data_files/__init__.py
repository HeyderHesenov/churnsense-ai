"""The seven files of a customer database, checked together and kept nowhere.

``contracts`` says what each file holds, ``columns`` reads one file, ``checks`` judges the
seven together, ``schemas`` is the answer and ``api`` the addresses. Reading a CSV, mapping its
columns and keeping personal columns out are the one-file check's own code
(``churnsense.workspace.reader``, ``mapping``, ``privacy``).
"""
