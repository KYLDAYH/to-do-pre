const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { JSDOM } = require("jsdom");

const html = readFileSync(join(process.cwd(), "index.html"), "utf8");
const script = readFileSync(join(process.cwd(), "index.js"), "utf8");
const storageKey = "to-do-tasks";

function openApp(savedTasks) {
  const dom = new JSDOM(html, { url: "https://todo.example/", runScripts: "outside-only" });
  if (savedTasks !== undefined) dom.window.localStorage.setItem(storageKey, savedTasks);
  dom.window.eval(script);
  return dom;
}

function getTasks(dom) {
  return Array.from(dom.window.document.querySelectorAll(".to-do__item-text"), (element) => element.textContent);
}

function submitTask(dom, value) {
  const document = dom.window.document;
  document.querySelector(".to-do__input").value = value;
  const event = new dom.window.Event("submit", { bubbles: true, cancelable: true });
  document.querySelector(".to-do__form").dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
}

function reopenApp(dom) {
  const savedTasks = dom.window.localStorage.getItem(storageKey);
  dom.window.close();
  return openApp(savedTasks === null ? undefined : savedTasks);
}

test("first load renders all six predefined tasks", () => {
  const dom = openApp();
  assert.deepEqual(getTasks(dom), [
    "Сделать проектную работу", "Полить цветы", "Пройти туториал по Реакту",
    "Сделать фронт для своего проекта", "Прогуляться по улице в солнечный день", "Помыть посуду",
  ]);
  dom.window.close();
});

test("submit prepends a task, clears the input, and persists the order", () => {
  let dom = openApp();
  submitTask(dom, "  Проверить проект  ");
  assert.equal(getTasks(dom)[0], "Проверить проект");
  assert.equal(dom.window.document.querySelector(".to-do__input").value, "");
  const expectedTasks = getTasks(dom);
  dom = reopenApp(dom);
  assert.deepEqual(getTasks(dom), expectedTasks);
  dom.window.close();
});

test("empty and whitespace-only submissions do not add tasks", () => {
  const dom = openApp();
  const initialTasks = getTasks(dom);
  submitTask(dom, "");
  submitTask(dom, "   ");
  assert.deepEqual(getTasks(dom), initialTasks);
  dom.window.close();
});

test("duplicate prepends the chosen task and persists it", () => {
  let dom = openApp(JSON.stringify(["Первая", "Вторая"]));
  dom.window.document.querySelectorAll(".to-do__item-button_type_duplicate")[1].click();
  assert.deepEqual(getTasks(dom), ["Вторая", "Первая", "Вторая"]);
  dom = reopenApp(dom);
  assert.deepEqual(getTasks(dom), ["Вторая", "Первая", "Вторая"]);
  dom.window.close();
});

test("delete removes the chosen task and persists an empty list", () => {
  let dom = openApp(JSON.stringify(["Первая", "Вторая"]));
  dom.window.document.querySelector(".to-do__item-button_type_delete").click();
  assert.deepEqual(getTasks(dom), ["Вторая"]);
  dom.window.document.querySelector(".to-do__item-button_type_delete").click();
  dom = reopenApp(dom);
  assert.deepEqual(getTasks(dom), []);
  dom.window.close();
});

test("edit focuses the task and saves its new text on blur", () => {
  let dom = openApp(JSON.stringify(["Старая задача"]));
  const document = dom.window.document;
  const textElement = document.querySelector(".to-do__item-text");
  document.querySelector(".to-do__item-button_type_edit").click();
  assert.equal(textElement.getAttribute("contenteditable"), "true");
  assert.equal(document.activeElement, textElement);
  textElement.textContent = "Новая задача";
  document.querySelector(".to-do__input").focus();
  assert.equal(textElement.getAttribute("contenteditable"), "false");
  dom = reopenApp(dom);
  assert.deepEqual(getTasks(dom), ["Новая задача"]);
  dom.window.close();
});

test("user input is rendered as text rather than HTML", () => {
  const dom = openApp();
  const value = '<img src=x onerror="alert(1)">';
  submitTask(dom, value);
  assert.equal(getTasks(dom)[0], value);
  assert.equal(dom.window.document.querySelector(".to-do__list img"), null);
  dom.window.close();
});

test("invalid saved data falls back to the predefined tasks", () => {
  for (const savedTasks of ["{broken", "null", "{}", '["task", 123]']) {
    const dom = openApp(savedTasks);
    assert.equal(getTasks(dom).length, 6);
    dom.window.close();
  }
});
