<template>
  <div class="page not-found-page">
    <div class="panel not-found-card">
      <div class="not-found-code">404</div>
      <h1>这个页面不存在</h1>
      <p>链接可能写错了，或者内容已经被移动。回到首页或学习路线继续学习吧。</p>
      <div class="not-found-actions">
        <el-button type="primary" @click="$router.push('/')">回到首页</el-button>
        <el-button @click="$router.push('/path')">学习路线</el-button>
      </div>
    </div>
  </div>
</template>
