/*
Copyright 2023 Bonitasoft S.A.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import type { Plugin, PluginConstructor, PluginHookName } from '../../src/index.js';
import type { GlobalOptions } from 'bpmn-visualization';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { BpmnVisualization as BaseBpmnVisualization } from 'bpmn-visualization';

import { BpmnVisualization } from '../../src/index.js';
import { createNewBpmnVisualizationWithoutContainer } from '../shared/bv-utilities.js';
import { insertBpmnContainerWithoutId } from '../shared/dom-utilities.js';
import { readFileSync } from '../shared/io-utilities.js';

test('No error when no plugin is defined', () => {
  const bpmnVisualization = createNewBpmnVisualizationWithoutContainer();
  expect(bpmnVisualization.getPlugin('unknown')).toBeUndefined();
});

class MyCustomPlugin1 implements Plugin {
  getPluginId(): string {
    return 'custom-plugin-1';
  }
  doSomethingSpecial(): number {
    return 5;
  }
}

test('Load a typed plugin and use it', () => {
  const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [MyCustomPlugin1] });
  const plugin = bpmnVisualization.getPlugin<MyCustomPlugin1>('custom-plugin-1')!;
  expect(plugin).toBeInstanceOf(MyCustomPlugin1);
  expect(plugin.doSomethingSpecial()).toBe(5);
});

test('Retrieve a plugin with an identifier that is not registered', () => {
  const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [MyCustomPlugin1] });
  expect(bpmnVisualization.getPlugin('unknown')).toBeUndefined();
});

test('Load a untyped plugin and use it', () => {
  const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [MyCustomPlugin1] });
  const plugin = bpmnVisualization.getPlugin('custom-plugin-1')!;
  expect(plugin).toBeInstanceOf(MyCustomPlugin1);
  expect(plugin.getPluginId()).toBe('custom-plugin-1');
  expect((plugin as MyCustomPlugin1).doSomethingSpecial()).toBe(5);
});

class MyCustomPlugin2 implements Plugin {
  getPluginId(): string {
    return 'custom-plugin-2';
  }
  doSomethingSpecial(): string {
    return 'I am awesome';
  }
}

test('Load several plugins and use them', () => {
  const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [MyCustomPlugin2, MyCustomPlugin1] });
  const plugin1 = bpmnVisualization.getPlugin('custom-plugin-1');
  expect(plugin1).toBeInstanceOf(MyCustomPlugin1);

  const plugin2 = bpmnVisualization.getPlugin<MyCustomPlugin2>('custom-plugin-2')!;
  expect(plugin2).toBeInstanceOf(MyCustomPlugin2);
  expect(plugin2.doSomethingSpecial()).toBe('I am awesome');
});

describe('Prevent multiple plugins with the same ID from loading', () => {
  test('Load the same plugin twice', () => {
    expect(() => new BpmnVisualization({ container: undefined!, plugins: [MyCustomPlugin1, MyCustomPlugin1] })).toThrow(
      "Plugin loading fails. It is not possible to register multiple plugins with the same 'custom-plugin-1' identifier.",
    );
  });

  test('Load 2 plugins with the same id', () => {
    class MyCustomPluginWithSameId implements Plugin {
      getPluginId(): string {
        return 'custom-plugin-1';
      }
      doThings(): { prop: string } {
        return { prop: 'alpha' };
      }
    }
    expect(() => new BpmnVisualization({ container: undefined!, plugins: [MyCustomPluginWithSameId, MyCustomPlugin1] })).toThrow(
      "Plugin loading fails. It is not possible to register multiple plugins with the same 'custom-plugin-1' identifier.",
    );
  });

  test('Load 2 plugins with the same id - one extending the other', () => {
    class MyCustomPlugin2Subclass extends MyCustomPlugin2 {
      doAnotherThing(): string {
        return 'this is the end';
      }
    }
    expect(() => new BpmnVisualization({ container: undefined!, plugins: [MyCustomPlugin2, MyCustomPlugin2Subclass] })).toThrow(
      "Plugin loading fails. It is not possible to register multiple plugins with the same 'custom-plugin-2' identifier.",
    );
  });
});

describe('Ensure that plugins are configured', () => {
  // Use a local intersection type instead of module augmentation of GlobalOptions: augmentation is global, so it would
  // leak the custom property to all tests and risk side effects. In application code, module augmentation is the
  // recommended way to pass custom properties to a plugin (see the README).
  type CustomGlobalOptions = GlobalOptions & {
    customValue?: string;
  };
  class ConfigurablePlugin implements Plugin {
    #isConfigured = false;
    #customValue = 'not configured';

    get isConfigured(): boolean {
      return this.#isConfigured;
    }
    get customValue(): string {
      return this.#customValue;
    }

    onConfigure(options: CustomGlobalOptions): void {
      this.#isConfigured = true;
      this.#customValue = options.customValue ?? 'no passed in options';
    }

    getPluginId(): string {
      return 'custom-configurable-plugin';
    }
  }

  test('Check the properties of the configurable plugin after construction', () => {
    const configurablePlugin = new ConfigurablePlugin();
    expect(configurablePlugin.isConfigured).toBeFalsy();
    expect(configurablePlugin.customValue).toBe('not configured');
  });

  test('Ensure that the configurable plugin is configured after BpmnVisualization initialization', () => {
    const bpmnVisualization = new BpmnVisualization({ container: undefined!, customValue: 'custom in options', plugins: [ConfigurablePlugin] } as CustomGlobalOptions);
    const configurablePlugin = bpmnVisualization.getPlugin<ConfigurablePlugin>('custom-configurable-plugin')!;
    expect(configurablePlugin.isConfigured).toBeTruthy();
    expect(configurablePlugin.customValue).toBe('custom in options'); // ensure that the options are passed to the plugin configuration
  });
});

/**
 * A plugin that implements none of the optional lifecycle methods. It is used in the tests checking that no error
 * occurs when a registered plugin doesn't implement the optional method involved in a given lifecycle step.
 */
class PluginWithoutOptionalMethods implements Plugin {
  getPluginId(): string {
    return 'custom-plugin-without-optional-methods';
  }
}

describe('Ensure that plugins are disposed', () => {
  class DisposablePlugin1 implements Plugin {
    onDispose = jest.fn();

    getPluginId(): string {
      return 'custom-disposable-plugin-1';
    }
  }

  class DisposablePlugin2 implements Plugin {
    onDispose = jest.fn();

    getPluginId(): string {
      return 'custom-disposable-plugin-2';
    }
  }

  test('Call onDispose on plugins that implement it and ignore the others when disposing BpmnVisualization', () => {
    const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [DisposablePlugin1, PluginWithoutOptionalMethods, DisposablePlugin2] });
    const disposablePlugin1 = bpmnVisualization.getPlugin<DisposablePlugin1>('custom-disposable-plugin-1')!;
    const disposablePlugin2 = bpmnVisualization.getPlugin<DisposablePlugin2>('custom-disposable-plugin-2')!;

    expect(() => bpmnVisualization.dispose()).not.toThrow();
    expect(disposablePlugin1.onDispose).toHaveBeenCalledTimes(1);
    expect(disposablePlugin2.onDispose).toHaveBeenCalledTimes(1);
  });
});

class LoadAwarePlugin1 implements Plugin {
  onBeforeLoad = jest.fn();
  onLoadSuccess = jest.fn();
  onLoadError = jest.fn();

  getPluginId(): string {
    return 'custom-load-aware-plugin-1';
  }
}

class LoadAwarePlugin2 implements Plugin {
  onBeforeLoad = jest.fn();
  onLoadSuccess = jest.fn();
  onLoadError = jest.fn();

  getPluginId(): string {
    return 'custom-load-aware-plugin-2';
  }
}

const validBpmnContent = readFileSync('./fixtures/bpmn/search-elements.bpmn');
const invalidBpmnContent = 'this is not valid BPMN content';

const setupLoadAwareVisualization = (): { bpmnVisualization: BpmnVisualization; loadAwarePlugin1: LoadAwarePlugin1; loadAwarePlugin2: LoadAwarePlugin2 } => {
  const bpmnVisualization = new BpmnVisualization({ container: insertBpmnContainerWithoutId(), plugins: [LoadAwarePlugin1, PluginWithoutOptionalMethods, LoadAwarePlugin2] });
  return {
    bpmnVisualization,
    loadAwarePlugin1: bpmnVisualization.getPlugin<LoadAwarePlugin1>('custom-load-aware-plugin-1')!,
    loadAwarePlugin2: bpmnVisualization.getPlugin<LoadAwarePlugin2>('custom-load-aware-plugin-2')!,
  };
};

describe('Ensure that plugins are notified before load', () => {
  test('Call onBeforeLoad on plugins that implement it and ignore the others when loading with BpmnVisualization', () => {
    const { bpmnVisualization, loadAwarePlugin1, loadAwarePlugin2 } = setupLoadAwareVisualization();

    expect(() => bpmnVisualization.load(validBpmnContent)).not.toThrow();
    expect(loadAwarePlugin1.onBeforeLoad).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin2.onBeforeLoad).toHaveBeenCalledTimes(1);
  });
});

describe('Ensure that plugins are notified on load success', () => {
  test('Call onLoadSuccess on plugins that implement it and ignore the others when loading with BpmnVisualization', () => {
    const { bpmnVisualization, loadAwarePlugin1, loadAwarePlugin2 } = setupLoadAwareVisualization();

    expect(() => bpmnVisualization.load(validBpmnContent)).not.toThrow();
    expect(loadAwarePlugin1.onLoadSuccess).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin2.onLoadSuccess).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin1.onLoadError).not.toHaveBeenCalled();
    expect(loadAwarePlugin2.onLoadError).not.toHaveBeenCalled();
  });
});

describe('Ensure that plugins are notified on load error', () => {
  test('Call onLoadError on plugins that implement it, rethrow and skip onLoadSuccess when loading fails', () => {
    const { bpmnVisualization, loadAwarePlugin1, loadAwarePlugin2 } = setupLoadAwareVisualization();

    expect(() => bpmnVisualization.load(invalidBpmnContent)).toThrow();
    expect(loadAwarePlugin1.onBeforeLoad).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin2.onBeforeLoad).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin1.onLoadError).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin2.onLoadError).toHaveBeenCalledTimes(1);
    expect(loadAwarePlugin1.onLoadError).toHaveBeenCalledWith(expect.any(Error));
    expect(loadAwarePlugin2.onLoadError).toHaveBeenCalledWith(expect.any(Error));
    expect(loadAwarePlugin1.onLoadSuccess).not.toHaveBeenCalled();
    expect(loadAwarePlugin2.onLoadSuccess).not.toHaveBeenCalled();
  });
});

// The tests below cover the robustness of the lifecycle dispatch: a plugin must not be able to break the host, nor
// the plugins registered after it, and disposal must happen exactly once.
describe('Ensure that plugins cannot break each other nor the host', () => {
  // Records `<pluginId>:<hookName>` for every hook actually reached, which is what makes "the later plugins still
  // ran" and "the hooks ran in registration order" assertable. Jest alone cannot express either.
  const hookCalls: string[] = [];
  // Installed in `beforeAll` and not in the `describe` body: the body runs during the collection phase, before any
  // test of the file, so spying there would silence `console.error` for the whole file instead of for these tests.
  let consoleErrorSpy: jest.SpiedFunction<typeof console.error>;

  beforeAll(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {
      // silence the failures these tests provoke on purpose
    });
  });
  beforeEach(() => {
    hookCalls.length = 0;
    consoleErrorSpy.mockClear();
  });
  afterAll(() => consoleErrorSpy.mockRestore());

  const createRecordingPlugin = (pluginId: string): PluginConstructor =>
    class implements Plugin {
      getPluginId = (): string => pluginId;
      onConfigure = (): void => void hookCalls.push(`${pluginId}:onConfigure`);
      onBeforeLoad = (): void => void hookCalls.push(`${pluginId}:onBeforeLoad`);
      onLoadSuccess = (): void => void hookCalls.push(`${pluginId}:onLoadSuccess`);
      onLoadError = (): void => void hookCalls.push(`${pluginId}:onLoadError`);
      onDispose = (): void => void hookCalls.push(`${pluginId}:onDispose`);
    };

  const createThrowingPlugin = (pluginId: string, throwingHook: PluginHookName): PluginConstructor => {
    const RecordingPlugin = createRecordingPlugin(pluginId);
    return class extends RecordingPlugin {
      constructor(bpmnVisualization: BpmnVisualization, options: GlobalOptions) {
        super(bpmnVisualization, options);
        this[throwingHook] = (): void => {
          hookCalls.push(`${pluginId}:${throwingHook}`);
          throw new Error(`boom-${pluginId}-${throwingHook}`);
        };
      }
    };
  };

  describe('Error isolation', () => {
    // One trigger per hook. Typed as a record over every hook name, so that a hook added to `Plugin` without a trigger
    // here fails the type check of the tests.
    const triggerHook: Record<PluginHookName, (plugins: PluginConstructor[]) => void> = {
      onConfigure: plugins => new BpmnVisualization({ container: undefined!, plugins }),
      onBeforeLoad: plugins => new BpmnVisualization({ container: insertBpmnContainerWithoutId(), plugins }).load(validBpmnContent),
      onLoadSuccess: plugins => new BpmnVisualization({ container: insertBpmnContainerWithoutId(), plugins }).load(validBpmnContent),
      onLoadError: plugins => expect(() => new BpmnVisualization({ container: insertBpmnContainerWithoutId(), plugins }).load(invalidBpmnContent)).toThrow(),
      onDispose: plugins => new BpmnVisualization({ container: undefined!, plugins }).dispose(),
    };

    test.each(Object.keys(triggerHook) as PluginHookName[])('Isolate a throwing %s hook: the later plugins still run and the failure is reported once', hookName => {
      triggerHook[hookName]([createRecordingPlugin('p1'), createThrowingPlugin('p2', hookName), createRecordingPlugin('p3')]);

      expect(hookCalls.filter(call => call.endsWith(`:${hookName}`))).toEqual([`p1:${hookName}`, `p2:${hookName}`, `p3:${hookName}`]);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining(`'${hookName}' hook of 1 plugin(s)`), [
        { pluginId: 'p2', error: expect.objectContaining({ message: `boom-p2-${hookName}` }) },
      ]);
    });

    test('Call onDispose on every plugin when one of them throws, and still dispose the instance', () => {
      const bpmnVisualization = new BpmnVisualization({
        container: insertBpmnContainerWithoutId(),
        plugins: [createRecordingPlugin('p1'), createThrowingPlugin('p2', 'onDispose'), createRecordingPlugin('p3'), PluginWithoutOptionalMethods],
      });

      expect(() => bpmnVisualization.dispose()).not.toThrow();

      expect(hookCalls.filter(call => call.endsWith(':onDispose'))).toEqual(['p1:onDispose', 'p2:onDispose', 'p3:onDispose']);
      // The core resources are released: its own guard only rejects a load once disposal completed.
      expect(() => bpmnVisualization.load(validBpmnContent)).toThrow('Cannot load BPMN diagram: the BpmnVisualization instance has been disposed');
    });

    test('Call onBeforeLoad and onLoadSuccess on every plugin when one of them throws, and still load', () => {
      const bpmnVisualization = new BpmnVisualization({
        container: insertBpmnContainerWithoutId(),
        plugins: [createRecordingPlugin('p1'), createThrowingPlugin('p2', 'onBeforeLoad'), createRecordingPlugin('p3')],
      });

      expect(() => bpmnVisualization.load(validBpmnContent)).not.toThrow();

      expect(hookCalls.filter(call => call.endsWith(':onBeforeLoad'))).toEqual(['p1:onBeforeLoad', 'p2:onBeforeLoad', 'p3:onBeforeLoad']);
      expect(hookCalls.filter(call => call.endsWith(':onLoadSuccess'))).toEqual(['p1:onLoadSuccess', 'p2:onLoadSuccess', 'p3:onLoadSuccess']);
      expect(hookCalls.filter(call => call.endsWith(':onLoadError'))).toHaveLength(0);
    });

    test('Call onLoadError on every plugin when one of them throws, and rethrow the load error unchanged', () => {
      const bpmnVisualization = new BpmnVisualization({
        container: insertBpmnContainerWithoutId(),
        plugins: [createRecordingPlugin('p1'), createThrowingPlugin('p2', 'onLoadError'), createRecordingPlugin('p3')],
      });

      let thrown: unknown;
      try {
        bpmnVisualization.load(invalidBpmnContent);
      } catch (error) {
        thrown = error;
      }

      // The hook failure must be reported, never substituted for the original error: the caller gets exactly the
      // error the same load raises without any plugin.
      let errorWithoutPlugins: unknown;
      try {
        new BpmnVisualization({ container: insertBpmnContainerWithoutId() }).load(invalidBpmnContent);
      } catch (error) {
        errorWithoutPlugins = error;
      }
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).message).toBe((errorWithoutPlugins as Error).message);
      expect(hookCalls.filter(call => call.endsWith(':onLoadError'))).toEqual(['p1:onLoadError', 'p2:onLoadError', 'p3:onLoadError']);
      expect(hookCalls.filter(call => call.endsWith(':onLoadSuccess'))).toHaveLength(0);
    });

    test('Call onConfigure on every plugin when one of them throws, and still construct the instance', () => {
      const bpmnVisualization = new BpmnVisualization({
        container: undefined!,
        plugins: [createRecordingPlugin('p1'), createThrowingPlugin('p2', 'onConfigure'), createRecordingPlugin('p3')],
      });

      expect(hookCalls).toEqual(['p1:onConfigure', 'p2:onConfigure', 'p3:onConfigure']);
      // A plugin that failed to configure stays registered: the host does not decide that it is unusable.
      expect(bpmnVisualization.getPlugin('p2')).toBeDefined();
    });

    test('Report every failing plugin of a single dispatch in one message', () => {
      const bpmnVisualization = new BpmnVisualization({
        container: undefined!,
        plugins: [createThrowingPlugin('p1', 'onDispose'), createThrowingPlugin('p2', 'onDispose'), createRecordingPlugin('p3')],
      });

      bpmnVisualization.dispose();

      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringMatching(/^\[bv-addons] .*'onDispose' hook of 2 plugin\(s\)/), [
        { pluginId: 'p1', error: expect.objectContaining({ message: 'boom-p1-onDispose' }) },
        { pluginId: 'p2', error: expect.objectContaining({ message: 'boom-p2-onDispose' }) },
      ]);
    });
  });

  describe('Hook failures go to the pluginHookErrorHandler option when set', () => {
    test('Pass every failure of a dispatch to the handler instead of the console', () => {
      const pluginHookErrorHandler = jest.fn();
      const bpmnVisualization = new BpmnVisualization({
        container: undefined!,
        plugins: [createThrowingPlugin('p1', 'onDispose'), createRecordingPlugin('p2'), createThrowingPlugin('p3', 'onDispose')],
        pluginHookErrorHandler,
      });

      bpmnVisualization.dispose();

      expect(pluginHookErrorHandler).toHaveBeenCalledTimes(1);
      expect(pluginHookErrorHandler).toHaveBeenCalledWith({
        hookName: 'onDispose',
        failures: [
          { pluginId: 'p1', error: expect.objectContaining({ message: 'boom-p1-onDispose' }) },
          { pluginId: 'p3', error: expect.objectContaining({ message: 'boom-p3-onDispose' }) },
        ],
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    });

    test('Receive the onConfigure failures, dispatched during the construction', () => {
      const pluginHookErrorHandler = jest.fn();
      new BpmnVisualization({ container: undefined!, plugins: [createThrowingPlugin('p1', 'onConfigure')], pluginHookErrorHandler });

      expect(pluginHookErrorHandler).toHaveBeenCalledWith({
        hookName: 'onConfigure',
        failures: [{ pluginId: 'p1', error: expect.objectContaining({ message: 'boom-p1-onConfigure' }) }],
      });
    });

    test('Fall back to the console when the handler throws, without breaking the host', () => {
      const bpmnVisualization = new BpmnVisualization({
        container: insertBpmnContainerWithoutId(),
        plugins: [createThrowingPlugin('p1', 'onDispose'), createRecordingPlugin('p2')],
        pluginHookErrorHandler: () => {
          throw new Error('handler failure');
        },
      });

      expect(() => bpmnVisualization.dispose()).not.toThrow();

      expect(hookCalls.filter(call => call.endsWith(':onDispose'))).toEqual(['p1:onDispose', 'p2:onDispose']);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(2);
      expect(consoleErrorSpy).toHaveBeenNthCalledWith(1, expect.stringContaining("'onDispose' hook of 1 plugin(s)"), [
        { pluginId: 'p1', error: expect.objectContaining({ message: 'boom-p1-onDispose' }) },
      ]);
      expect(consoleErrorSpy).toHaveBeenNthCalledWith(2, expect.stringContaining('pluginHookErrorHandler'), expect.objectContaining({ message: 'handler failure' }));
      expect(() => bpmnVisualization.load(validBpmnContent)).toThrow('Cannot load BPMN diagram: the BpmnVisualization instance has been disposed');
    });
  });

  describe('Disposal happens once and releases the plugins', () => {
    test('Do not call onDispose again on a second dispose', () => {
      const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [createRecordingPlugin('p1'), createRecordingPlugin('p2')] });

      bpmnVisualization.dispose();
      expect(() => bpmnVisualization.dispose()).not.toThrow();

      expect(hookCalls.filter(call => call.endsWith(':onDispose'))).toEqual(['p1:onDispose', 'p2:onDispose']);
    });

    test('Do not call onDispose again when a plugin disposes the instance from its own onDispose', () => {
      // Unsupported, see `Plugin.onDispose`, but it must not recurse. Clearing the plugin map cannot prevent it: the
      // map is cleared after the dispatch, so only the flag set before the dispatch stops the nested call.
      const SelfDisposingPlugin: PluginConstructor = class extends createRecordingPlugin('self-disposing') {
        constructor(bpmnVisualization: BpmnVisualization, options: GlobalOptions) {
          super(bpmnVisualization, options);
          this.onDispose = (): void => {
            hookCalls.push('self-disposing:onDispose');
            bpmnVisualization.dispose();
          };
        }
      };
      const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [SelfDisposingPlugin, createRecordingPlugin('p2')] });

      bpmnVisualization.dispose();

      expect(hookCalls.filter(call => call.endsWith(':onDispose'))).toEqual(['self-disposing:onDispose', 'p2:onDispose']);
    });

    test('Return undefined from getPlugin after dispose', () => {
      const bpmnVisualization = new BpmnVisualization({ container: undefined!, plugins: [createRecordingPlugin('p1')] });
      expect(bpmnVisualization.getPlugin('p1')).toBeDefined();

      bpmnVisualization.dispose();

      expect(bpmnVisualization.getPlugin('p1')).toBeUndefined();
    });

    test('Call no hook on a disposed instance', () => {
      const bpmnVisualization = new BpmnVisualization({ container: insertBpmnContainerWithoutId(), plugins: [createRecordingPlugin('p1')] });
      bpmnVisualization.dispose();
      hookCalls.length = 0;

      expect(() => bpmnVisualization.load(validBpmnContent)).toThrow('Cannot load BPMN diagram: the BpmnVisualization instance has been disposed');

      expect(hookCalls).toHaveLength(0);
    });
  });

  describe('Failed registration releases what was already built', () => {
    // The instance is never handed back when the registration fails, so the release of the core resources can only be
    // observed on the base class.
    let coreDisposeSpy: jest.SpiedFunction<typeof BaseBpmnVisualization.prototype.dispose>;
    beforeEach(() => {
      coreDisposeSpy = jest.spyOn(BaseBpmnVisualization.prototype, 'dispose');
    });
    afterEach(() => coreDisposeSpy.mockRestore());

    test('Dispose the plugins already registered when an identifier is duplicated', () => {
      expect(
        () =>
          new BpmnVisualization({
            container: insertBpmnContainerWithoutId(),
            plugins: [createRecordingPlugin('p1'), createRecordingPlugin('duplicated'), createRecordingPlugin('duplicated')],
          }),
      ).toThrow("Plugin loading fails. It is not possible to register multiple plugins with the same 'duplicated' identifier.");

      // The plugin that triggered the failure never enters the registry, so it is disposed on its own, where it was
      // constructed, hence first. The registered ones follow, in registration order.
      expect(hookCalls).toEqual(['duplicated:onDispose', 'p1:onDispose', 'duplicated:onDispose']);
      // The registration threw before the configure loop, and the cleanup must not retroactively configure anything.
      expect(hookCalls.filter(call => call.endsWith(':onConfigure'))).toHaveLength(0);
      expect(coreDisposeSpy).toHaveBeenCalledTimes(1);
    });

    test('Dispose the plugins already registered when a plugin constructor throws, and let the error reach the caller', () => {
      const FailingPlugin: PluginConstructor = class extends createRecordingPlugin('failing') {
        constructor(bpmnVisualization: BpmnVisualization, options: GlobalOptions) {
          super(bpmnVisualization, options);
          throw new Error('cannot set up');
        }
      };

      expect(
        () =>
          new BpmnVisualization({
            container: insertBpmnContainerWithoutId(),
            plugins: [createRecordingPlugin('p1'), FailingPlugin, createRecordingPlugin('p3')],
          }),
      ).toThrow('cannot set up');

      // Unlike a hook failure, a construction failure is fatal. The plugin that threw never completed, so it gets no
      // `onDispose`, and the ones declared after it are never constructed. Only what was registered is released.
      expect(hookCalls).toEqual(['p1:onDispose']);
      expect(coreDisposeSpy).toHaveBeenCalledTimes(1);
    });

    test('Report but do not mask the duplicate identifier error when a plugin onDispose throws during the cleanup', () => {
      expect(
        () =>
          new BpmnVisualization({
            container: insertBpmnContainerWithoutId(),
            plugins: [createThrowingPlugin('p1', 'onDispose'), createRecordingPlugin('duplicated'), createRecordingPlugin('duplicated')],
          }),
      ).toThrow("Plugin loading fails. It is not possible to register multiple plugins with the same 'duplicated' identifier.");

      expect(hookCalls).toContain('duplicated:onDispose');
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });

    test('Report but do not mask the duplicate identifier error when the duplicate itself throws from its onDispose', () => {
      expect(
        () =>
          new BpmnVisualization({
            container: insertBpmnContainerWithoutId(),
            plugins: [createRecordingPlugin('duplicated'), createThrowingPlugin('duplicated', 'onDispose')],
          }),
      ).toThrow("Plugin loading fails. It is not possible to register multiple plugins with the same 'duplicated' identifier.");

      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining("'onDispose' hook of 1 plugin(s)"), [
        { pluginId: 'duplicated', error: expect.objectContaining({ message: 'boom-duplicated-onDispose' }) },
      ]);
    });
  });
});
