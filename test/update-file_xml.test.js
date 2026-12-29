// @ts-check

import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import updateFile from "../app/update-file.js";
import tmpFixture from "./lib/tmp-fixture.js";

const newVersion = "3.14.1592";
const cwd = process.cwd();
const fixtureDir = "./test/fixtures";

const consoleLog = console.log;

// ref https://github.com/mochajs/mocha/wiki/Mess-with-globals
const cleanup = () => {
  console.log = consoleLog;
};

beforeEach(() => {
  const tmpFix = tmpFixture(fixtureDir);
  process.chdir(tmpFix);
});

afterEach(() => {
  process.chdir(cwd);
  cleanup();
});

describe("XML files", () => {
  test("should report the previous version (xml file)", async () => {
    const file = "file.xml";
    let output = "";
    console.log = (str) => (output += str); // mock console.log

    const result = await updateFile(file, newVersion, {});
    expect(result).toHaveProperty("oldVersion");
    expect(output).toMatch(result.oldVersion);
  });

  test("should increment the root-level version attribute in an xml file", async () => {
    const file = "file.xml";
    await updateFile(file, newVersion, { quiet: true });
    const actual = await fs.readFile(file);

    expect(actual.toString()).toMatch(`<version>${newVersion}</version>`);
  });

  test("should add root-level version attribute in an xml files without versions", async () => {
    const file = "no-version.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = await fs.readFile(file);

    expect(actual.toString()).toMatch(`<version>${newVersion}</version>`);
    expect(result.oldVersion).toBeUndefined();
  });

  test("Should not add a second version element if one already exists", async () => {
    const file = "file.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    expect(result).toHaveProperty("oldVersion");
    expect(result.data).not.toMatch(result.oldVersion);
  });

  test("Should not add a top-level version element if CData contains a version", async () => {
    const file = "comments.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();

    expect(actual).not.toMatch(`<version>${result.oldVersion}</version>`);
    expect(actual).not.toMatch(`<version>${newVersion}</version>`);
  });

  test("Should keep empty CData", async () => {
    const file = "empty-cdata.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).not.toMatch(`<version>${result.oldVersion}</version>`);
    expect(actual).toMatch("<![CDATA[]]>");
  });

  test("Should check empty CData (whitespace is not empty)", async () => {
    const file = "empty-cdata-whitespace.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).not.toMatch(`<version>${result.oldVersion}</version>`);
    expect(actual).toMatch("<![CDATA[ ");
    expect(actual).toMatch(" ]]>");
  });

  test("should add a version to an empty Version element", async () => {
    const file = "empty-version.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`<version>${newVersion}</version>`);
    expect(result.oldVersion).toBeUndefined();
  });

  test("should add a version to an empty Version element (Self-closing)", async () => {
    const file = "empty-version-self-closing.xml";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`<version>${newVersion}</version>`);
    expect(result.oldVersion).toBeUndefined();
  });

  test("should update a version despite an extra element", async () => {
    const file = "version-with-extra-element.xml";
    await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`<version>${newVersion}`);
    expect(actual).toMatch(/<extra\s*\/>/);
  });

  test("should update version despite a comment existing before root element", async () => {
    const file = "root-comment.xml";
    await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`<version>${newVersion}`);
  });

  test("should add a custom top-level attribute in an xml file when missing", async () => {
    const file = "no-version.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["project-version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`project-version="${newVersion}"`);
  });

  test("should set a custom top-level attribute value in an xml file when value is emtpy", async () => {
    const file = "top-level-attribute-empty.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["project-version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`project-version="${newVersion}"`);
  });

  test("should increment a custom top-level attribute value in an xml file", async () => {
    const file = "top-level-attribute.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["project-version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`project-version="${newVersion}"`);
  });

  test("should increment a custom top-level attribute value in an xml file when key starts with ~", async () => {
    const file = "top-level-attribute.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["~project-version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`project-version="${newVersion}"`);
  });

  test("should increment a nested custom attribute in an xml file", async () => {
    const file = "nested-custom-attribute.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["gupdate/app/updatecheck~version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(
      `<updatecheck codebase="https://domain.com/extension.crx" version="${newVersion}"`,
    );
  });

  test("should set custom attribute value in an xml file when attribute has no value", async () => {
    const file = "nested-custom-attribute-no-value.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["gupdate/app/updatecheck~version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(
      `<updatecheck codebase="https://domain.com/extension.crx" version="${newVersion}"`,
    );
  });

  test("should add custom attribute in an xml file when element has no attributes", async () => {
    const file = "nested-custom-attribute-missing.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["gupdate/app/updatecheck~version"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`<updatecheck version="${newVersion}"`);
  });

  test("should add version element when no matching keys found", async () => {
    const file = "nested-custom-attribute.xml";
    await updateFile(file, newVersion, {
      quiet: true,
      xml: { keys: ["some/key~some-attribute"] },
    });
    const actual = (await fs.readFile(file)).toString();
    expect(actual).toMatch(`<version>${newVersion}`);
  });

  describe("fast-xml-parser", () => {
    /**
     * Write an XML string to a file in the temp fixture dir, update it
     * and return the result and the new file contents
     */
    /**
     * @param {string} xml
     * @param {Record<string, any>} [options]
     */
    const bump = async (xml, options = {}) => {
      const file = "inline-test.xml";
      await fs.writeFile(file, xml);
      const result = await updateFile(file, newVersion, {
        quiet: true,
        ...options,
      });
      const actual = (await fs.readFile(file)).toString();
      return { result, actual };
    };

    test("keeps a DOCTYPE declaration", async () => {
      const doctype = '<!DOCTYPE note SYSTEM "Note.dtd">';
      const { actual } = await bump(
        `<?xml version="1.0"?>\n${doctype}\n<note>\n  <version>1.0.0</version>\n</note>\n`,
      );
      expect(actual).toMatch(`?>\n${doctype}\n<note>`);
      expect(actual).toMatch(`<version>${newVersion}</version>`);
    });

    test("keeps a DOCTYPE with an internal subset", async () => {
      const doctype = '<!DOCTYPE note [\n  <!ENTITY who "Tove">\n]>';
      const { actual } = await bump(
        `<?xml version="1.0"?>\n${doctype}\n<note><to>&who;</to></note>`,
      );
      expect(actual).toMatch(doctype);
      expect(actual).toMatch("<to>&who;</to>");
    });

    test("keeps processing instructions", async () => {
      const pi = '<?xml-stylesheet type="text/xsl" href="style.xsl"?>';
      const { actual } = await bump(
        `<?xml version="1.0"?>\n${pi}\n<root><version>1.0.0</version></root>`,
      );
      expect(actual).toMatch(`<?xml version="1.0"?>\n${pi}\n<root>`);
    });

    test("does not decode or re-encode entities", async () => {
      const { actual } = await bump(
        `<root>\n  <version>1.0.0</version>\n  <t>a &amp; b &lt; c</t>\n  <q attr="x &quot;y&quot;"/>\n</root>`,
      );
      expect(actual).toMatch("<t>a &amp; b &lt; c</t>");
      expect(actual).toMatch('<q attr="x &quot;y&quot;"/>');
    });

    test("keeps values as strings", async () => {
      const { actual } = await bump(
        `<root><version>1.0</version><n>007</n><b>true</b></root>`,
      );
      expect(actual).toMatch("<n>007</n>");
      expect(actual).toMatch("<b>true</b>");
    });

    test("keeps the trailing newline", async () => {
      const withNewline = await bump(`<root><version>1.0.0</version></root>\n`);
      expect(withNewline.actual).toMatch(/<\/root>\n$/);

      const without = await bump(`<root><version>1.0.0</version></root>`);
      expect(without.actual).toMatch(/<\/root>$/);
    });

    test("adds a version to an empty root element", async () => {
      const { actual } = await bump(`<?xml version="1.0"?>\n<root/>`);
      expect(actual).toMatch(
        `<root>\n  <version>${newVersion}</version>\n</root>`,
      );
    });

    test("puts CDATA among elements on its own line", async () => {
      const { actual } = await bump(
        `<root><![CDATA[ Version: 1.0.0 ]]><item/></root>`,
      );
      expect(actual).toMatch(
        `<root>\n  <![CDATA[ Version: ${newVersion} ]]>\n  <item/>\n</root>`,
      );
    });

    test("throws on invalid XML", async () => {
      const bumpXML = (await import("../app/lib/bump-xml.js")).default;
      const config = { xml: {}, prefixes: [] };
      expect(() => bumpXML("<root><open></root>", newVersion, config)).toThrow(
        /Invalid XML/,
      );
      expect(() => bumpXML('{"version": "1.0.0"}', newVersion, config)).toThrow(
        /Invalid XML/,
      );
    });

    test("throws when no root element is found", async () => {
      const bumpXML = (await import("../app/lib/bump-xml.js")).default;
      const dropRoot = {
        xml: {
          parser: {
            updateTag: (/** @type {string} */ tag) =>
              tag === "root" ? false : tag,
          },
        },
        prefixes: [],
      };
      expect(() =>
        bumpXML(`<?xml version="1.0"?>\n<root/>`, newVersion, dropRoot),
      ).toThrow("Invalid XML: No root element found.");

      const namelessNode = {
        xml: { parser: { updateTag: () => ":@" } },
        prefixes: [],
      };
      expect(() => bumpXML("<root/>", newVersion, namelessNode)).toThrow(
        "Invalid XML: No root element found.",
      );
    });

    test("works when xml config is omitted", async () => {
      const bumpXML = (await import("../app/lib/bump-xml.js")).default;
      const result = bumpXML(
        "<root><version>1.0.0</version></root>",
        newVersion,
        { prefixes: [] },
      );
      expect(result.oldVersion).toBe("1.0.0");
      expect(result.data).toMatch(`<version>${newVersion}</version>`);
    });

    test("handles a CDATA node with no text child", async () => {
      const { actual } = await bump(
        `<root><empty/><version>1.0.0</version></root>`,
        {
          xml: {
            parser: {
              updateTag: (/** @type {string} */ tag) =>
                tag === "empty" ? "#cdata" : tag,
            },
          },
        },
      );
      expect(actual).toMatch("<![CDATA[]]>");
      expect(actual).toMatch(`<version>${newVersion}</version>`);
    });

    test("indents with a number of spaces", async () => {
      const { actual } = await bump(`<root><version>1.0.0</version></root>`, {
        xml: { spaces: 4 },
      });
      expect(actual).toMatch(`<root>\n    <version>`);
    });

    test("indents with a string", async () => {
      const { actual } = await bump(`<root><version>1.0.0</version></root>`, {
        xml: { spaces: "\t" },
      });
      expect(actual).toMatch(`<root>\n\t<version>`);
    });

    test("passes builder options to fast-xml-parser", async () => {
      const { actual } = await bump(
        `<root>\n  <version>1.0.0</version>\n  <empty/>\n</root>`,
        { xml: { builder: { suppressEmptyNode: false } } },
      );
      expect(actual).toMatch("<empty></empty>");
    });

    test("warns about unsupported (xml-js) options", async () => {
      let output = "";
      console.log = (str) => (output += str);
      await bump(`<root><version>1.0.0</version></root>`, {
        quiet: false,
        xml: { compact: false, indentCdata: true },
      });
      expect(output).toMatch("compact, indentCdata");
    });

    test("reports the old version of a nested key", async () => {
      const file = "nested-custom-attribute.xml";
      const result = await updateFile(file, newVersion, {
        quiet: true,
        xml: { keys: ["gupdate/app/updatecheck~version"] },
      });
      expect(result.oldVersion).toEqual("44.33.22");
    });

    test("doesn't add a version element when an earlier key matched", async () => {
      const { actual } = await bump(
        `<root a="1.0.0">\n  <child b="1.0.0"/>\n</root>`,
        { xml: { keys: ["root/child~b", "no/match~here"] } },
      );
      expect(actual).toMatch(`<child b="${newVersion}"/>`);
      expect(actual).not.toMatch("<version>");
    });

    test("doesn't set a key attribute on a parent when the path is incomplete", async () => {
      const { actual } = await bump(`<root>\n  <app/>\n</root>`, {
        xml: { keys: ["root/app/updatecheck~version"] },
      });
      expect(actual).not.toMatch(`<app version=`);
      expect(actual).toMatch(`<version>${newVersion}</version>`);
    });

    describe("<version> elements (#88)", () => {
      test("fills empty version elements, with no old version", async () => {
        for (const xml of [
          "<root><version></version></root>",
          "<root><version/></root>",
        ]) {
          const { result, actual } = await bump(xml);
          expect(actual).toBe(
            `<root>\n  <version>${newVersion}</version>\n</root>`,
          );
          expect(result.oldVersion).toBeUndefined();
        }
      });

      test("treats whitespace-only version elements as empty", async () => {
        for (const xml of [
          "<root><version> </version></root>",
          "<root>\n  <version>\n    \n  </version>\n</root>",
        ]) {
          const { result, actual } = await bump(xml);
          expect(actual).toBe(
            `<root>\n  <version>${newVersion}</version>\n</root>`,
          );
          expect(result.oldVersion).toBeUndefined();
        }
      });

      test("trims a pretty-printed semver", async () => {
        const { result, actual } = await bump(
          "<root>\n  <version>\n    1.2.3\n  </version>\n</root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>${newVersion}</version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("an empty version element keeps an earlier old version", async () => {
        const { result } = await bump(
          "<root><![CDATA[ Version: 1.0.0 ]]><version/></root>",
        );
        expect(result.oldVersion).toBe("1.0.0");
      });

      test("replaces a semver", async () => {
        const { result, actual } = await bump(
          "<root><version>1.2.3</version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>${newVersion}</version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("replaces a semver inside text", async () => {
        const { result, actual } = await bump(
          "<root><version>This is the version: 1.2.3</version></root>",
        );
        expect(actual).toMatch(
          `<version>This is the version: ${newVersion}</version>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("leaves text with no semver unchanged", async () => {
        const { result, actual } = await bump(
          "<root><version>1.0 (beta)</version></root>",
        );
        expect(actual).toMatch("<version>1.0 (beta)</version>");
        expect(result.oldVersion).toBeUndefined();
      });

      test("replaces every semver, reporting the first", async () => {
        const { result, actual } = await bump(
          "<root><version>1.2.3 and 4.5.6-beta.1</version></root>",
        );
        expect(actual).toMatch(
          `<version>${newVersion} and ${newVersion}</version>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("keeps attributes on the version element", async () => {
        const { actual } = await bump(
          '<root><version type="release" id="v">1.2.3</version></root>',
        );
        expect(actual).toMatch(
          `<version type="release" id="v">${newVersion}</version>`,
        );
      });

      test("updates CDATA in place without adding a text node (#52)", async () => {
        const { result, actual } = await bump(
          "<root><version><![CDATA[1.0.0]]></version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>\n    <![CDATA[${newVersion}]]>\n  </version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.0.0");
      });

      test("keeps the text around a semver in CDATA", async () => {
        const { result, actual } = await bump(
          "<root><version><![CDATA[This is the version: 1.2.3]]></version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>\n    <![CDATA[This is the version: ${newVersion}]]>\n  </version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("leaves CDATA with no semver unchanged", async () => {
        const { result, actual } = await bump(
          "<root><version><![CDATA[no version here]]></version></root>",
        );
        expect(actual).toBe(
          "<root>\n  <version>\n    <![CDATA[no version here]]>\n  </version>\n</root>",
        );
        expect(result.oldVersion).toBeUndefined();
      });

      test("replaces every semver in CDATA, reporting the first", async () => {
        const { result, actual } = await bump(
          "<root><version><![CDATA[1.2.3 and 4.5.6]]></version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>\n    <![CDATA[${newVersion} and ${newVersion}]]>\n  </version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("updates text and keeps child elements", async () => {
        const { result, actual } = await bump(
          "<root><version>Version 1.2.3<extra/></version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>Version ${newVersion}\n    <extra/>\n  </version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("updates CDATA and keeps child elements", async () => {
        const { result, actual } = await bump(
          "<root><version><![CDATA[1.2.3]]><extra/></version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version>\n    <![CDATA[${newVersion}]]>\n    <extra/>\n  </version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });

      test("leaves a version element holding only elements alone", async () => {
        const { result, actual } = await bump(
          "<root><version><extra/></version></root>",
        );
        expect(actual).toBe(
          "<root>\n  <version>\n    <extra/>\n  </version>\n</root>",
        );
        expect(result.oldVersion).toBeUndefined();
      });

      test.each([
        ["v<![CDATA[1.2.3]]>", `v<![CDATA[${newVersion}]]>`],
        ["1.2.3 <![CDATA[build]]>", `${newVersion} <![CDATA[build]]>`],
        ["<![CDATA[release ]]>1.2.3", `<![CDATA[release ]]>${newVersion}`],
        ["1.2<![CDATA[.3]]> or 1.2.3", `1.2<![CDATA[.3]]> or ${newVersion}`],
      ])(
        "updates complete semvers in mixed content: %s (#90)",
        async (input, expected) => {
          const { result, actual } = await bump(
            `<root><version>${input}</version></root>`,
            { xml: { builder: { format: false } } },
          );
          expect(actual).toBe(`<root><version>${expected}</version></root>`);
          expect(result.oldVersion).toBe("1.2.3");
        },
      );

      test("updates text and CDATA in order, leaving nested versions alone (#90)", async () => {
        const { result, actual } = await bump(
          "<root><version><![CDATA[ 1.2.3 ]]>and 4.5.6<extra>7.8.9</extra></version></root>",
        );
        expect(actual).toBe(
          `<root>\n  <version><![CDATA[ ${newVersion} ]]>and ${newVersion}\n    <extra>7.8.9</extra>\n  </version>\n</root>`,
        );
        expect(result.oldVersion).toBe("1.2.3");
      });
    });
  });
});
