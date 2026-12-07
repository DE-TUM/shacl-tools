# SHACL Tools website

Overview site for the SHACL tools of the Data Engineering Group at TUM. It is a static site for GitHub Pages: no build step, no server.

## What is in here

| Path | Purpose |
|---|---|
| `index.html` | The page, including the intro text on the start page |
| `assets/site.css` | Styles |
| `assets/site.js` | Rendering, graph and admin area |
| `assets/config.js` | Which repository the admin area saves to |
| `data/site.json` | All content: projects, classes, papers, people, relations |
| `icons/` | Icons uploaded through the admin area |

## Set up

1. Create a **public** repository `shacl-tools` in the DE-TUM organisation and push these files to the `main` branch.
2. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
3. After about a minute the site is at `https://de-tum.github.io/shacl-tools/`.

If the repository has another name or owner, change `owner` and `repo` in `assets/config.js`.

## Edit content in the admin area

Open the site, choose **Admin** in the sidebar, and paste a GitHub token. Every save is one commit to `data/site.json`; the public site shows it about a minute later.

### Create a token

Each admin creates their own token:

1. On github.com open **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Resource owner:** DE-TUM. (An organisation owner may have to allow or approve fine-grained tokens first.)
3. **Repository access:** Only select repositories → `shacl-tools`.
4. **Repository permissions:** Contents → Read and write. Nothing else.
5. Set an expiry date and generate the token.

You need write access to the repository yourself; the token cannot do more than you can.

### How the token is handled

- The page sends it only to `api.github.com`.
- It is kept in the memory of the open tab and forgotten when the tab is closed or reloaded. It is not written to browser storage, because all DE-TUM Pages sites share the address `de-tum.github.io`.
- A password manager can save and fill it.
- If a token leaks, revoke it under the same settings page. The worst case is unwanted content edits, which Git history can undo.

### Things to know

- **Hidden projects are not secret.** "Hidden" removes a project from the site, but it stays readable in `data/site.json` because the repository is public. Add work under review only once it may be public.
- **Two admins at once:** if someone else saved after you opened the admin area, your save is refused. Reload the page and repeat the change.
- **Uploaded icons** are committed to `icons/` (PNG, JPEG, SVG or WebP, at most 200 KB).

## Edit content by hand

`data/site.json` can also be edited directly on github.com. The lists are:

- `categories`: the classes/steps. `lifecycle` marks a step in the life of a shape; `hue` (0 to 359) is the colour in the graph.
- `projects`: `category` is a class id; `status` is `public` or `hidden`; `icon` is one of the built-in icons (`wand`, `speech`, `brain`, `delta`, `chart`, `scale`, `shape`, `funnel`) unless `iconFile` points to an image.
- `papers`: `authors` holds people ids, `projects` holds project ids.
- `people`: `id`, `name`, optional `link`.
- `relations`: `from` and `to` are project ids, `type` is one of `relationTypes`.

## Preview locally

The page loads `data/site.json`, which browsers block when the file is opened directly. Start a local web server in this folder instead:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.

## Content to check before going public

The project texts were drafted from the READMEs and paper abstracts and should be checked by the authors. Still missing:

- Author lists for the UpSHACL, SHACL Dashboard and NL2SHACL-Bench papers.
- The SHACL Dashboard entry links to the evaluation data on Zenodo, not to the paper.
