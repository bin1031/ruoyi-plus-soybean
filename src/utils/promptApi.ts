import { createApp, defineComponent, h, onMounted, ref } from 'vue';
import type { FormInst, FormItemRule } from 'naive-ui';
import { NButton, NDialogProvider, NForm, NFormItem, NInput } from 'naive-ui';

export interface PromptOptions {
  confirmButtonText?: string;
  cancelButtonText?: string;
  inputPattern?: RegExp;
  inputErrorMessage?: string;
  title?: string;
  defaultValue?: string;
  [key: string]: any;
}

export function promptApi(title = '请输入', defaultValue = '', options: PromptOptions = {}) {
  const {
    confirmButtonText = '确认',
    cancelButtonText = '取消',
    inputPattern,
    inputErrorMessage = '输入内容无效'
  } = options;

  return new Promise<{ value: string } | null>((resolve, reject) => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const PromptComponent = defineComponent({
      setup() {
        const dialogProvider = ref<InstanceType<typeof NDialogProvider> | null>(null);
        const inputValue = ref(defaultValue);
        const formRef = ref<FormInst | null>(null);

        const rules = {
          value: [
            {
              validator: (_rule: FormItemRule, value: string) => {
                if (!value.trim()) {
                  return new Error('输入不能为空');
                }
                if (inputPattern && !inputPattern.test(value)) {
                  return new Error(inputErrorMessage);
                }
                return true;
              },
              trigger: 'blur'
            }
          ]
        };

        const showPrompt = () => {
          if (!dialogProvider.value) {
            return;
          }
          const dialog = dialogProvider.value.create({
            title,
            content: () =>
              h(
                NForm,
                {
                  ref: formRef,
                  model: { value: inputValue.value },
                  rules
                },
                {
                  default: () => [
                    h(
                      NFormItem,
                      { path: 'value', label: '输入内容' },
                      {
                        default: () => [
                          h(NInput, {
                            value: inputValue.value,
                            'onUpdate:value': val => {
                              inputValue.value = val;
                            }
                          })
                        ]
                      }
                    )
                  ]
                }
              ),
            action: () =>
              h('div', { style: { textAlign: 'right' } }, [
                h(
                  NButton,
                  {
                    style: { marginRight: '10px' },
                    onClick: () => {
                      reject(new Error('Cancelled'));
                      dialog.destroy();
                      document.body.removeChild(container);
                    }
                  },
                  { default: () => cancelButtonText }
                ),
                h(
                  NButton,
                  {
                    type: 'primary',
                    onClick: async () => {
                      if (!formRef.value) {
                        return;
                      }
                      formRef.value.validate((errors: any) => {
                        if (!errors) {
                          resolve({ value: inputValue.value });
                          dialog.destroy();
                          document.body.removeChild(container);
                        }
                      });
                    }
                  },
                  { default: () => confirmButtonText }
                )
              ])
          });
        };

        onMounted(showPrompt);

        return () => h(NDialogProvider, { ref: dialogProvider });
      }
    });

    const app = createApp(PromptComponent);
    app.mount(container);
  });
}
