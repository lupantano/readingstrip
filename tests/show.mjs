import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

// GNOME Shell 46 PopupSwitchMenuItem only emits toggled from toggle().
class Switch {
    state = false;
    connect(signal, callback) { this[signal] = callback; }
    setToggleState(state) { this.state = state; }
    toggle() {
        this.state = !this.state;
        this.toggled(this, this.state);
    }
}

function start(enabled) {
    const keys = {};
    const settings = {
        connect() {},
        get_boolean: key => key === 'enabled' ? enabled : true,
        set_boolean(key, value) { if (key === 'enabled') enabled = value; },
    };
    const source = readFileSync(new URL('../extension.js', import.meta.url), 'utf8');
    const ReadingStrip = runInNewContext(source.slice(source.indexOf('const Strip ='))
        .replace('export default class', 'class') + '\nReadingStrip', {
        Extension: class { metadata = {}; },
        GObject: {registerClass: cls => cls},
        St: {Widget: class { visible = false; }, Icon: class {}},
        Gio: {icon_new_for_string: path => path},
        PanelMenu: {Button: class {
            menu = {addMenuItem() {}, addAction() {}};
            add_child() {}
        }},
        PopupMenu: {PopupSwitchMenuItem: Switch},
        Main: {
            panel: {addToStatusArea() {}},
            wm: {addKeybinding(name, settings, flags, mode, fn) { keys[name] = fn; }},
        },
        Meta: {KeyBindingFlags: {}},
        Shell: {ActionMode: {}},
        getPointerWatcher: () => ({addWatch: () => ({remove() {}})}),
        _: text => text,
    });
    const extension = new ReadingStrip();
    extension.getSettings = () => settings;
    extension.onSettingsChanged = () => {};
    extension.enable();

    function check(visible) {
        assert.equal(extension.sMiddle.visible, visible);
        assert.equal(extension._buttonSwitchItem.state, visible);
        assert.equal(enabled, visible);
        assert.equal(Boolean(extension.pointerWatch), visible);
        assert.equal(extension._icon.gicon, visible ? extension._icon_on : extension._icon_off);
    }
    return {keys, check, menu: extension._buttonSwitchItem};
}

test('the shortcut and menu stay in sync', () => {
    const {keys, check, menu} = start(false);
    keys.show();
    check(true);
    menu.toggle();
    check(false);
    keys.show();
    keys.show();
    check(false);
});

test('restore a visible strip before the first shortcut', () => {
    const {keys, check} = start(true);
    check(true);
    keys.show();
    check(false);
});
