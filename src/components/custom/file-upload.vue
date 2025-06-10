<script setup lang="ts">
import { computed, ref, useAttrs, watch } from 'vue';
import type { UploadFileInfo, UploadProps } from 'naive-ui';
import { cloneDeep } from 'lodash-es';
import { fetchBatchDeleteOss, listByIds } from '@/service/api/system/oss';
import { getToken } from '@/store/modules/auth/shared';
import { getServiceBaseURL } from '@/utils/service';

defineOptions({
  name: 'FileUpload'
});

interface Props {
  action?: string;
  data?: Record<string, any>;
  defaultUpload?: boolean;
  showTip?: boolean;
  max?: number;
  accept?: string;
  fileSize?: number;
  uploadType?: 'file' | 'image';
  modelValue?: string | string[] | any[]; // 用于回显
}

const props = withDefaults(defineProps<Props>(), {
  action: `/resource/oss/upload`,
  data: undefined,
  defaultUpload: true,
  showTip: true,
  max: 5,
  accept: '',
  fileSize: 5,
  uploadType: 'file',
  modelValue: ''
});

const attrs: UploadProps = useAttrs();

const accept = computed(() => {
  return props.uploadType === 'file' ? '.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.pdf' : '.jpg,.jpeg,.png,.gif,.bmp,.webp';
});

let fileNum = 0;
const fileList = ref<UploadFileInfo[]>([]);

const needRelaodData = ref(false);
const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

defineExpose({
  needRelaodData
});
watch(
  () => props.modelValue,
  async (newValue: string | any[] | string[]) => {
    if (!newValue) {
      fileList.value = [];
      return;
    }

    let list: UploadFileInfo[] = [];

    if (Array.isArray(newValue)) {
      list = newValue as UploadFileInfo[];
    } else {
      try {
        const res = await listByIds(newValue);
        list = res.data;
      } catch (error) {
        list = [];
        throw new Error(`获取文件列表失败: ${error}`);
      }
    }

    fileList.value = list.map((item: any) => {
      if (typeof item === 'string') {
        return {
          id: item,
          name: item,
          url: item,
          status: 'finished'
        } as UploadFileInfo;
      }

      return {
        id: String(item.ossId),
        name: item.fileName,
        url: item.url,
        status: 'finished'
      } as UploadFileInfo;
    });
  },
  { deep: true, immediate: true }
);

const isHttpProxy = import.meta.env.DEV && import.meta.env.VITE_HTTP_PROXY === 'Y';
const { baseURL } = getServiceBaseURL(import.meta.env, isHttpProxy);

const headers: Record<string, string> = {
  Authorization: `Bearer ${getToken()}`,
  clientid: import.meta.env.VITE_APP_CLIENT_ID!
};

// 拷贝一份当前的FileList
let currentFileList: UploadFileInfo[] = [];

function beforeUpload(options: { file: UploadFileInfo; fileList: UploadFileInfo[] }) {
  currentFileList = cloneDeep(fileList.value);

  fileNum += 1;
  const { file } = options;

  // 校检文件类型
  if (props.accept) {
    const fileName = file.name.split('.');
    const fileExt = `.${fileName[fileName.length - 1]}`;
    const isTypeOk = props.accept.split(',')?.includes(fileExt);
    if (!isTypeOk) {
      window.$message?.error(`文件格式不正确, 请上传 ${props.accept} 格式文件!`);
      return false;
    }
  }

  if (accept.value && !file.name.match(new RegExp(accept.value.replace(/\./g, '\\.').replace(/,/g, '|')))) {
    window.$message?.error(`文件格式不正确, 请上传 ${accept.value} 格式文件!`);
    return false;
  }

  // 校检文件名是否包含特殊字符
  if (file.name.includes(',')) {
    window.$message?.error('文件名不正确，不能包含英文逗号!');
    return false;
  }
  // 校检文件大小
  if (props.fileSize && file.file?.size) {
    const isLt = file.file?.size / 1024 / 1024 < props.fileSize;
    if (!isLt) {
      window.$message?.error(`上传文件大小不能超过 ${props.fileSize} MB!`);
      return false;
    }
  }
  return true;
}

function isErrorState(xhr: XMLHttpRequest) {
  const responseText = xhr?.responseText;
  const response = JSON.parse(responseText);
  return response.code !== 200;
}

// 对象转成指定字符串分隔
const listToString = (list: any[]) => {
  let strs = '';
  const separator = ',';
  for (const i in list) {
    if (undefined !== list[i].id && list[i].url?.indexOf('blob:') !== 0) {
      strs += list[i].id + separator;
    }
  }
  return strs !== '' ? strs.substring(0, strs.length - 1) : '';
};

// 上传中的文件列表
const uploadingFiles = ref<any[]>([]);

function handleFinish(options: { file: UploadFileInfo; event?: ProgressEvent }) {
  fileNum -= 1;
  const { file } = options;

  // 标记当前文件上传完成
  const target = event?.target as XMLHttpRequest;
  const responseText = target?.responseText;
  const uploadFileResp = JSON.parse(responseText).data;

  uploadingFiles.value.push({
    id: uploadFileResp.ossId,
    name: uploadFileResp.fileName,
    url: uploadFileResp.url
  });

  // 检查是否所有文件都上传完成
  if (fileNum === 0) {
    // 所有文件上传完成，执行批量查询
    handleAllFilesUploaded();
    window.$message?.success('上传成功');
  }

  return file;
}

async function handleAllFilesUploaded() {
  fileList.value = [...currentFileList, ...uploadingFiles.value];
  uploadingFiles.value = [];
  const fileIds = listToString(fileList.value);
  emit('update:modelValue', fileIds);
  needRelaodData.value = true;
}

function handleError(options: { file: UploadFileInfo; event?: ProgressEvent }) {
  const { event } = options;
  // @ts-expect-error Ignore type errors
  const responseText = event?.target?.responseText;
  const msg = JSON.parse(responseText).msg;
  window.$message?.error(msg || '上传失败');
}

async function handleRemove(file: UploadFileInfo) {
  if (file.status !== 'finished') {
    return;
  }
  fileList.value = fileList.value.filter(item => item.id !== file.id);
  const fileIds = listToString(fileList.value);
  emit('update:modelValue', fileIds);
  needRelaodData.value = true;
  const { error } = await fetchBatchDeleteOss([file.id]);
  if (error) return;

  window.$message?.success('删除成功');
}
</script>

<template>
  <NUpload
    v-bind="attrs"
    v-model:file-list="fileList"
    :action="`${baseURL}${action}`"
    :data="data"
    :headers="headers"
    :max="max"
    :accept="accept"
    :multiple="max > 1"
    directory-dnd
    :default-upload="defaultUpload"
    :list-type="uploadType === 'image' ? 'image-card' : 'text'"
    :is-error-state="isErrorState"
    @finish="handleFinish"
    @error="handleError"
    @before-upload="beforeUpload"
    @remove="({ file }) => handleRemove(file)"
  >
    <NUploadDragger v-if="uploadType === 'file'">
      <div class="mb-12px flex-center">
        <SvgIcon icon="material-symbols:unarchive-outline" class="text-58px color-#d8d8db dark:color-#a1a1a2" />
      </div>
      <NText class="text-16px">点击或者拖动文件到该区域来上传</NText>
      <NP v-if="showTip" depth="3" class="mt-8px text-center">
        请上传
        <template v-if="fileSize">
          大小不超过
          <b class="text-red-500">{{ fileSize }}MB</b>
        </template>
        <template v-if="accept">
          ，且格式为
          <b class="text-red-500">{{ accept.replaceAll(',', '/') }}</b>
        </template>
        的文件
      </NP>
    </NUploadDragger>
  </NUpload>
  <NP v-if="showTip && uploadType === 'image'" depth="3" class="mt-12px">
    请上传
    <template v-if="fileSize">
      大小不超过
      <b class="text-red-500">{{ fileSize }}MB</b>
    </template>
    <template v-if="accept">
      ，且格式为
      <b class="text-red-500">{{ accept.replaceAll(',', '/') }}</b>
    </template>
    的文件
  </NP>
</template>

<style scoped></style>
