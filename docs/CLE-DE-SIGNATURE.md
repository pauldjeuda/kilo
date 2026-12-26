# La clé de signature de Kilo

Android accepte une mise à jour seulement si elle est signée avec la même clé que la version installée. Cette clé n'est pas dans le dépôt : il est public.

**Une seule fois :**
1. Ouvrez https://github.com/pauldjeuda/kilo/settings/secrets/actions
2. « New repository secret ». Nom : `KILO_KEYSTORE_BASE64`. Valeur : tout le contenu de `cle-pour-github.txt`.
3. « New repository secret ». Nom : `KILO_KEYSTORE_PASSWORD`. Valeur : le contenu de `mot-de-passe.txt`.
4. Onglet Actions, « Kilo », « Run workflow » : la version publiée est signée avec votre clé.
5. Gardez les trois fichiers à deux endroits sûrs. Perdus, vous ne pourrez plus mettre Kilo à jour.

Sans ces secrets, la version est publiée comme « essai », avec une clé jetable. Il faut la désinstaller avant d'installer la suivante, et ses données sont perdues.
