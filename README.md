# version-everything

#### Version: 1.0.0

Use npm to version all kinds of projects, not just JavaScript

[![npm](https://img.shields.io/npm/v/version-everything.svg)](https://www.npmjs.com/package/version-everything)
[![codecov](https://codecov.io/gh/joemaller/version-everything/graph/badge.svg?token=YeSK4SK8rr)](https://codecov.io/gh/joemaller/version-everything)
[![Coverage Status](https://coveralls.io/repos/github/joemaller/version-everything/badge.svg)](https://coveralls.io/github/joemaller/version-everything)
[![Maintainability](https://qlty.sh/gh/joemaller/projects/version-everything/maintainability.svg)](https://qlty.sh/gh/joemaller/projects/version-everything)
[![formatted with biome](https://img.shields.io/badge/formatted_with-biome-60a5fa.svg)](https://biomejs.dev)

Synchronize versions from package.json into additional text or structured data files. When called from npm's **version** script, all versioned files in a project will be updated and committed with a single command.

```sh
    npm install --save-dev version-everything
```

Node.js 22.18 or newer is required.

## How to version everything

There are several ways version-everything can be used, the only requirement is an array of files to synchronize versions into. The files can be text (php, css, markdown, whatever) or structured data (JSON, YAML, XML or plists).

The file list is an array, taken from the first of these that is set:

1. Command line arguments
2. The config [cosmiconfig](https://www.npmjs.com/package/cosmiconfig) finds for `version-everything`

Cosmiconfig checks the project directory and stops at the first config. A `version-everything` key in **package.json** is checked before **version-everything.config.js**, **.version-everythingrc**, and the other filenames it loads, so a config file does not override that key when both are present.

File lists may include glob patterns like `src/**/block.json`. Patterns are matched relative to the current working directory. A pattern that matches no files only logs a warning, but a plain file name that can't be read is an error (see [API](#api)).

### npm lifecycle script in package.json

The simplest way to use _version-everything_ is to hook into npm's version event. Once set up, a single `npm` command will update, commit and tag all versioned files in a project.

Add something like the following to your project's package.json file:

```json
{
  "version": "1.3.6",
  "scripts": {
    "version": "version-everything && git add -u"
  },
  "version-everything": {
    "files": [
      "README.md",
      "example_wordpress_plugin.php",
      "styles.css",
      "manifest.json",
      "sadness.xml"
    ]
  }
}
```

Now running a command like `npm version minor` will bump the project version and update version strings in all listed files. It's that easy!

Some structured data files may be formatted using default settings.

### Replacing version strings

In text files, the following version strings will be updated.

- `Version: 1.2.34`
- `/* Version: 1.2.34 */` (single-line CSS block comments)
- `### Version: 2.34.5` (Markdown headings)
- `* @version 4.5.67` and `/** @version 4.5.67 */` ([PHPDoc tags](https://docs.phpdoc.org/guide/references/phpdoc/tags/version.html#version))
- `v0.6.0` (At end-of-line)
- `LABEL version="1.2.34"` (Dockerfiles)
- `"Project-Id-Version: My Plugin 1.2.34\n"` (gettext `.pot` and `.po` translation files)

_Notes:_ Colons are optional. Simple v-prefixed, [git-tag](https://git-scm.com/book/en/v2/Git-Basics-Tagging) style version strings must appear at the end of a line.

#### Additional Prefixes

Additional string or RegExp patterns can be added to the list of default patterns and will match against plain text files. `prefix` and `prefixes` accept a string, a RegExp, or a mixed array of either. Empty strings are ignored.

String prefixes are regular expression source, not literal text. Characters like `.`, `+`, `(` or `?` have their RegExp meaning, so the prefix `"v1.0 "` also matches `v1x0 1.2.3`. Escape them with a backslash to match literally (`"v1\\.0 "` in JavaScript or JSON, `'v1\.0 '` in a shell), or use a RegExp literal like `/v1\.0 /`.

Only a RegExp prefix's `source` is used. Its flags are ignored: prefixes always match case-insensitively, on every line (`^` and `$` match at line breaks) and at every occurrence. Values passed with the CLI `--prefix` flag are strings, so they are regex source too.

Prefixes passed on the command line or to the API replace any `prefix` or `prefixes` set in a config file; they are not added to them. Arguments with only empty prefixes are ignored, so the config's prefixes still apply. (ref: [#64](https://github.com/joemaller/version-everything/issues/64))

When any prefix remains, structured data files are processed first as plain text, and structured version updates only run if that plain-text pass finds no matches. That pass also includes the default patterns (`Version:`, end-of-line `v1.2.3`, `@version`, Dockerfile `LABEL`, and gettext `Project-Id-Version`), so any non-empty prefix enables them—for example, updating both a `# Version: 1.2.3` comment and an unquoted `version: 1.2.3` line in YAML. (ref: [#15](https://github.com/joemaller/version-everything/issues/15#issuecomment-1685039468))

### version-everything config files

This project uses [cosmiconfig](https://www.npmjs.com/package/cosmiconfig) to load config files. The file-key should be `version-everything`, so files like `.version-everythingrc` or `.version-everythingrc.js` will work. JSON (a `version-everything` key in `package.json`, or a `.version-everythingrc.json` file), YAML, CommonJS, and ES module configs are all supported.

Config files should export a simple JS object and look something like this (a config file which only exports an array will be treated as the list of files). In an ES module project (`"type": "module"`), use `export default` in a `.js` or `.mjs` config file:

```js
// version-everything.config.js (or version-everything.config.mjs)
export default {
  files: ["README.md", "example_wordpress_plugin.php", "styles.css"],
  prefix: "namespace/img:", // a string, regexp literal or mixed array of either
  json: {
    /* optional json config object, keys pass directly to JSON.stringify */
  },
  yaml: {
    /* optional yaml config object, passed to the yaml library */
  },
  xml: {
    /* optional xml config object, see options.xml below */
  },
};
```

In a CommonJS project, the same object can be exported with `module.exports` from a `.js` config file, or from a `.cjs` config file (`version-everything.config.cjs`) in any project type.

### Replacing xml attribute values

Version-everything can increment custom attributes in xml files when a keys array is set in the xml config object:

```js
{
	"xml": {
		"keys": [
			"~project-version",
			"root~project-version",
			"element/hierarchy/relative/to/root~attribute-name"
		]
	}
}
```

This option will add the attribute when missing, set the value when attribute is present but has no value and modify the value when attribute exists and has value.

The `/` character is used to specify nesting of elements (based on element names). When using this syntax the first element is **always the root element**.

The `~` character is used to specify the end of the hierarchy and beginning of attribute name. When the `~` character is missing or is the first character the operation will be applied to the root element (regardless of its name). To perform the operation only on a specific root element specify its name before the `~` character.

### Plist files

Apple's plist files are parsed independently from standard XML. A `Version` key will be added to the root `<dict>` element. Following convention, all plist keys are title-case.

### ES Module Imports

Version-everything can be used like any other esm Node module. The version string will be pulled from package.json and should be treated as a global constant or envvar.

```js
import versionEverything from "version-everything";

await versionEverything({
  files: ["README.md", "file.json"],
  json: { space: 4 },
});
```

This project is [pure ESM](https://gist.github.com/sindresorhus/a39789f98801d908bbc7ff3ecc99d99c).

Only the package root (`version-everything`) and `version-everything/package.json` can be imported. Deep imports such as `version-everything/app/update-file.js` or `version-everything/index.js` are blocked by the package `exports` map and fail with `ERR_PACKAGE_PATH_NOT_EXPORTED`.

### Command Line Interface (CLI)

When run from the command line, all arguments following the command are assumed to be file paths. This command would sync versions into `readme.md` and `manifest.json`:

```sh
$ version-everything readme.md manifest.json
```

If any listed file can't be read, parsed or written, the command prints the error message to stderr and exits with code 1. The other files are still updated. When several files fail, each error is printed on its own line. A glob pattern that matches no files only logs a warning.

#### Other CLI flags

The following additional flags map to version-everything settings. Run `version-everything -h` for full usage info.

- `-p`, `--package-json` `<path to package.json file>`<br>Loads a specific package.json file. When present, this will also be used as the starting location for Cosmiconfig.

- `-n`, `--dry-run`<br> Runs the command without modifying any files.
- `-q`, `--quiet`<br> Run the command silently, without showing update messages.
- `--prefix <prefixes...>`<br>One or more additional pattern prefixes to match against. Empty strings are ignored. When file names follow the prefixes, end the prefix list with `--`. These replace any prefixes set in a config file.

#### Conflicting arguments

If a **package.json** is specified, it will be loaded first, then any subsequent args will be applied on top. So if **package.json** were to contain a `version-everything.files` array, that array would be overwritten by any list of files provided to the command line. Prefixes work the same way: `--prefix` values replace the config's `prefix` and `prefixes`.

### Recognized File Extensions

Files with the following extensions will be recognized as structured text and parsed accordingly.

- **JSON** - `.json`
- **XML** - `.xml`
- **YAML** - `.yml`, `.yaml`
- **PLIST** - `.plist`
- **TEXT** - `.markdown`, `.md`, `.mdown`, `.po`, `.pot`, `.sh`, `.text`, `.txt`

## Upgrading to 1.0

Version 1.0 tightens error handling and replaces the XML library. These are the changes that can affect an existing setup.

- **Node.js 22.18 or newer is required.** Earlier 0.x releases accepted any Node 22.
- **`versionEverything()` returns a Promise.** It resolves after every file has been processed, and errors reject it instead of being thrown. Await the call inside `try`/`catch`, see [API](#versioneverythingoptions).
- **A file that can't be processed is an error.** A listed file that can't be read (missing, unreadable, a folder), parsed or written rejects the Promise, and the CLI prints the error to stderr and exits 1. Earlier versions logged a warning for unreadable files and exited 0, and a file that failed to parse printed a raw stack trace. The other files are still updated first. Parse errors name the file: `Unable to update malformed.json: Unexpected end of JSON input`. ([#86](https://github.com/joemaller/version-everything/issues/86), [#65](https://github.com/joemaller/version-everything/issues/65))
- **A JSON file needs an object at its root.** A file whose root is an array, `null`, a string or a number has no place for a `version` key. Earlier versions reformatted it and logged `Updated file.json from undefined to 1.2.3` although no version was written. It now fails with `Unable to update file.json: The root of a JSON file must be an object to hold a version, found array.` A [prefix](#additional-prefixes) that matches in the file still updates it. ([#62](https://github.com/joemaller/version-everything/issues/62))
- **`--prefix` replaces config prefixes.** Prefixes passed on the command line or to the API replace any `prefix` or `prefixes` set in a config file instead of being added to them, see [Additional Prefixes](#additional-prefixes). ([#64](https://github.com/joemaller/version-everything/issues/64))
- **Files with an unknown or missing extension are tried in a new order:** naked JSON, naked XML, plain text, then YAML. YAML is only used when the file is already a mapping with a top-level `version` key, and these files never get a `version` key added. Earlier versions tried YAML before plain text, which could rewrite files like Dockerfiles. ([#56](https://github.com/joemaller/version-everything/issues/56))
- **XML uses [fast-xml-parser][] instead of [xml-js][].** Other xml-js options are ignored with a warning, and some XML output changes slightly. See [Migrating XML options](#migrating-xml-options) for the replacements and the full list of changes. Two behaviors in `<version>` elements may be surprising:
  - Each semver in the element's text is replaced and everything else is kept, including quotes and surrounding text. `<version>"1.2.3"</version>` becomes `<version>"2.0.0"</version>` and `<version>Version: 1.2.3 (beta)</version>` becomes `<version>Version: 2.0.0 (beta)</version>`. Earlier versions replaced the whole text with the bare version.
  - A version wrapped in CDATA is now updated and stays CDATA. A CDATA section is written on its own indented line unless the element also contains text. Earlier versions did not update it. ([#52](https://github.com/joemaller/version-everything/issues/52), [#76](https://github.com/joemaller/version-everything/issues/76))
- **Deep imports are blocked.** Only `version-everything` and `version-everything/package.json` can be imported, see [ES Module Imports](#es-module-imports). ([#67](https://github.com/joemaller/version-everything/issues/67))
- **There is no `CHANGELOG.md`.** Release notes are generated for each [GitHub release](https://github.com/joemaller/version-everything/releases).

## API

### versionEverything([options])

Returns a Promise that resolves when all files have been processed.

Errors reject the returned Promise. This includes an invalid version, an unreadable `package.json`, a config file that fails to load, and a listed file that can't be read, parsed or written (for example a missing file, a file without read permission, or a folder).

Every listed file is attempted, and all of them have finished, before the Promise rejects. Files that could be updated are updated. If one file failed, the Promise rejects with that file's original error, such as `ENOENT: no such file or directory, open 'no-such-file.txt'`. If more than one file failed, it rejects with an [`AggregateError`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/AggregateError): its `message` lists each failure on its own line, and its `errors` array holds the original errors. ([#86](https://github.com/joemaller/version-everything/issues/86))

A glob pattern that matches no files is not an error. A warning is logged and the Promise still resolves.

> [!IMPORTANT]
> A file that can't be read is now an error. Earlier versions logged a `⚠️ Could not update` warning, skipped the file and still resolved, so the command line exited 0. A misspelled or moved file in a `files` list now fails the run instead of passing silently.

> [!IMPORTANT]
> Errors are no longer thrown synchronously. Earlier versions threw an invalid version, a missing `package.json` or a config error straight from the call, so a plain `try`/`catch` caught them even without `await`. These now reject the returned Promise instead, and a call that isn't awaited (or given a `.catch()`) will report them as an unhandled rejection, which stops Node by default. Await the call inside `try`/`catch`:
>
> ```js
> try {
>   await versionEverything({ files: ["README.md"] });
> } catch (err) {
>   console.error(err.message);
> }
> ```

All keys are optional. `options.files` is _practically_ required, without a list of files there's nothing to do.

#### options

Type: `object`
All keys are optional.

##### options.files

Type: `array`

An array containing the files which will be versioned.

##### options.version

Type: `string`

A valid SemVer version. Overrides the version in `package.json`. The command line has no equivalent flag, so the CLI always reads the version from a `package.json` file.

If no `package.json` is found, a version must be provided explicitly — here, or as `version` in a config file — otherwise the call rejects with an error saying so. A config file `version` is only used in that case; it never overrides a `package.json` version.

##### options.prefix

Type: `string|RegExp|[string|RegExp]`

A string, RegExp, or a mixed array of either. Empty strings are ignored. Remaining prefixes are added to the list of standard version patterns replaced in plain-text files. The same value can be passed as `prefixes`. Prefixes passed here replace any set in a config file. Strings are treated as regular expression source, see [Additional Prefixes](#additional-prefixes).

##### options.packageJson

Type: `string`

Path to a specific `package.json` file, relative to the current working directory. Its `version` is used unless `options.version` is set, and its location is where Cosmiconfig starts searching for a config file. Without it, the closest `package.json` above the current working directory is used, and the config search starts there. If no `package.json` is found at all, the config search starts in the current working directory instead, and a version must be provided explicitly (see [options.version](#optionsversion)). The CLI equivalent is `-p`, `--package-json`. This option is read from the options passed in, not from a config file.

##### options.dryRun

Type: `boolean`<br>
Default: `false`

Process every file and log what would change, without writing anything. The CLI equivalent is `-n`, `--dry-run`.

##### options.quiet

Type: `boolean`<br>
Default: `false`

Suppress log output. The CLI equivalent is `-q`, `--quiet`.

##### options.json

Type: `object`

Three keys from the `json` object will be passed directly to [`JSON.parse`][jsonparse] or [`JSON.stringify`][stringify]: **`space`** which sets indentation from an integer or string, a **[`reviver`][reviver]** function and a **[`replacer`][replacer]** function/array. See the [JSON docs][stringify] for more info.

Default JSON Options:

```js
{
  space: 2,
  replacer: null,
  reviver: null,
}
```

A fourth key, **`sort`**, is off by default. When `true`, the updated JSON is sorted with [sort-package-json][] before it is written. This applies to every file handled as JSON, not only `package.json` files: known `package.json` fields move to the top in the standard order and the remaining top-level keys are sorted alphabetically.

##### options.xml

Type: `object`

XML files are read and written with [fast-xml-parser][]. The `xml` object accepts these keys:

- **`keys`** - Attributes to update, see [Replacing xml attribute values](#replacing-xml-attribute-values).
- **`spaces`** - Indentation, either a number of spaces or a string such as `"\t"`. Default: `2`.
- **`parser`** - Options passed to fast-xml-parser's [`XMLParser`][fxp parser options].
- **`builder`** - Options passed to [`XMLBuilder`][fxp builder options]. fast-xml-parser writes XML with [fast-xml-builder][], which is where these options are documented.

Default XML Options:

```js
{
  spaces: 2,
}
```

Some fast-xml-parser options are required for version-everything to work, and always override `parser` and `builder` settings: `preserveOrder`, `ignoreAttributes`, `attributeNamePrefix`, `textNodeName`, `cdataPropName`, `commentPropName` and `processEntities`.

Entities like `&amp;` are copied through unchanged and values are kept as strings, so numbers like `007` are not rewritten. Comments, CDATA, processing instructions and `<!DOCTYPE>` declarations are kept. Elements containing both text and child elements (mixed content) may be re-indented.

##### Migrating XML options

Before version 1.0, XML files were processed with [xml-js][], and the `xml` object was passed straight to it. Most projects only used `spaces` or `keys`, which work as before. Other xml-js options are ignored, and version-everything logs a warning listing them.

| xml-js option               | Replacement                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spaces`                    | Unchanged.                                                                                                                                                |
| `keys`                      | Unchanged. (Not an xml-js option.)                                                                                                                        |
| `compact`                   | Remove it. Only full documents were ever supported.                                                                                                       |
| `indentCdata`               | Remove it. CDATA sections between elements are always placed on their own indented line, which matches the old default.                                   |
| `fullTagEmptyElement: true` | `builder: { suppressEmptyNode: false }`                                                                                                                   |
| `spaces: 0` (single line)   | `builder: { format: false }`                                                                                                                              |
| Any other xml-js option     | Remove it. Check the fast-xml-parser [`XMLParser`][fxp parser options] options and the [fast-xml-builder][fxp builder options] options for an equivalent. |

Changes to XML output:

- A trailing newline at the end of the file is kept. It used to be removed.
- Empty CDATA blocks `<![CDATA[]]>` are kept. They used to be removed.
- Processing instructions after the XML declaration, such as `<?xml-stylesheet ...?>`, are written on their own line.
- Files which aren't valid XML are rejected with an error describing the problem. Files without a recognized extension then fall through to the structured JSON and XML attempts, then plain-text handling, then YAML handling only when the file already parses as a YAML mapping with a top-level `version` key; unknown-extension files never get a `version` key added.
- In a `<version>` element, each semver in the text or CDATA is replaced and the rest is kept, so `<version>Version: 1.2.3</version>` keeps `Version: `. Text without a semver is left alone. CDATA stays CDATA. Empty elements get the new version. Elements holding only other elements are left alone.
- When a `<version>` element mixes text and CDATA, each direct text or CDATA node is updated separately, in order. For example, `<version>v<![CDATA[1.2.3]]></version>` becomes `<version>v<![CDATA[2.0.0]]></version>`. The first semver replaced in the element supplies `oldVersion`. Versions split across nodes, such as `1.2<![CDATA[.3]]>`, and versions inside child elements are left alone.
- When using `keys`:
  - Old versions from nested keys like `a/b~version` are now reported.
  - A `<version>` element is no longer added when an earlier key matched but a later one didn't.
  - An attribute is no longer set on an element partway along a path that doesn't fully match.

##### options.yaml

Type: `object`

Merged with a minimal set of defaults, then passed to the [yaml][] library when parsing and writing the document. See the [yaml options docs][yaml options] for available options.

Default YAML Options:

```js
{
  nullStr: "",
}
```

### Notes

**npm** may fail to commit/tag files when `package.json` is nested below the git repository root. Ref: [npm#18795][npm18795]

Enabling `push.followTags` in Git's global config is highly recommended: `git config --global push.followTags true`

[xml-js]: https://www.npmjs.com/package/xml-js
[fast-xml-parser]: https://www.npmjs.com/package/fast-xml-parser
[fast-xml-builder]: https://github.com/NaturalIntelligence/fast-xml-builder
[fxp parser options]: https://github.com/NaturalIntelligence/fast-xml-parser/blob/master/docs/v4%2C%20v5/2.XMLparseOptions.md
[fxp builder options]: https://github.com/NaturalIntelligence/fast-xml-builder/blob/main/docs/Builder_v1.md
[jsonparse]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse
[stringify]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify
[reviver]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse#using_the_reviver_parameter
[replacer]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify#the_replacer_parameter
[sort-package-json]: https://www.npmjs.com/package/sort-package-json
[yaml]: https://www.npmjs.com/package/yaml
[yaml options]: https://eemeli.org/yaml/#options
[npm18795]: https://github.com/npm/npm/issues/18795
