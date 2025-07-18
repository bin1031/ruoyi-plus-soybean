<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { NImage, NSpin } from 'naive-ui';
import { useLoading } from '@sa/hooks';
import { fetchGetOssListByIds } from '@/service/api/system/oss';

defineOptions({
  name: 'TableImage'
});

interface Props {
  /** OSS ID，可以是单个ID或逗号分隔的多个ID */
  ossId?: string | number;
  /** 图片宽度 */
  width?: number | string;
  /** 图片高度 */
  height?: number | string;
  /** 是否显示加载状态 */
  showLoading?: boolean;
  /** 图片样式类名 */
  class?: string;
  /** 是否可预览 */
  preview?: boolean;
  /** 预览时的缩放比例 */
  previewScale?: number;
  /** 是否显示错误占位符 */
  showErrorPlaceholder?: boolean;
  /** 错误占位符文本 */
  errorText?: string;
}

const props = withDefaults(defineProps<Props>(), {
  ossId: '',
  width: 60,
  height: 60,
  showLoading: true,
  class: '',
  preview: true,
  previewScale: 1,
  showErrorPlaceholder: true,
  errorText: '图片加载失败'
});

const { loading, startLoading, endLoading } = useLoading();
const imageUrl = ref<string>('');
const imageError = ref(false);

/** 获取OSS图片信息 */
async function fetchOssImage(ossId: string | number) {
  if (!ossId) {
    imageUrl.value = '';
    return;
  }

  startLoading();
  imageError.value = false;

  try {
    const { error, data } = await fetchGetOssListByIds([ossId]);
    if (error || !data || data.length === 0) {
      imageError.value = true;
      return;
    }

    const ossItem = data[0];
    imageUrl.value = ossItem.url;
  } catch {
    imageError.value = true;
  } finally {
    endLoading();
  }
}

/** 处理图片加载错误 */
function handleImageError() {
  imageError.value = true;
}

/** 处理图片加载成功 */
function handleImageLoad() {
  imageError.value = false;
}

// 监听OSS ID变化
watch(
  () => props.ossId,
  newOssId => {
    if (newOssId) {
      fetchOssImage(newOssId);
    } else {
      imageUrl.value = '';
      imageError.value = false;
    }
  },
  { immediate: true }
);

// 组件挂载时获取图片
onMounted(() => {
  if (props.ossId) {
    fetchOssImage(props.ossId);
  }
});
</script>

<template>
  <div class="table-image-wrapper">
    <!-- 加载状态 -->
    <NSpin v-if="loading && showLoading" :size="16" />

    <!-- 图片显示 -->
    <NImage
      v-else-if="imageUrl && !imageError"
      :src="imageUrl"
      :width="props.width"
      :height="props.height"
      :class="props.class"
      :preview="props.preview"
      :preview-scale="props.previewScale"
      object-fit="cover"
      @error="handleImageError"
      @load="handleImageLoad"
    />

    <!-- 错误占位符 -->
    <div
      v-else-if="showErrorPlaceholder"
      :style="{
        width: typeof props.width === 'number' ? `${props.width}px` : props.width,
        height: typeof props.height === 'number' ? `${props.height}px` : props.height
      }"
      class="error-placeholder"
    >
      <div class="error-content">
        <SvgIcon icon="material-symbols:image-not-supported-outline" class="error-icon" />
        <span class="error-text">{{ errorText }}</span>
      </div>
    </div>

    <!-- 空状态 -->
    <div
      v-else
      :style="{
        width: typeof props.width === 'number' ? `${props.width}px` : props.width,
        height: typeof props.height === 'number' ? `${props.height}px` : props.height
      }"
      class="empty-placeholder"
    />
  </div>
</template>

<style scoped>
.table-image-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
}

.error-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #f5f5f5;
  border: 1px dashed #d9d9d9;
  border-radius: 4px;
  color: #999;
}

.error-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.error-icon {
  font-size: 16px;
  color: #ccc;
}

.error-text {
  font-size: 12px;
  color: #999;
  text-align: center;
}

.empty-placeholder {
  background-color: transparent;
}

/* 暗色主题适配 */
:global(.dark) .error-placeholder {
  background-color: #1f1f1f;
  border-color: #434343;
}

:global(.dark) .error-text {
  color: #666;
}

:global(.dark) .error-icon {
  color: #666;
}
</style>
