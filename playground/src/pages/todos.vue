<script setup lang="ts">
import type { Todo } from '@/demos/TodoList/types'
import TodoItem from '@/demos/TodoList/components/TodoItem.vue'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { ref } from 'vue'
import {
  useCollection,
  useFirestore,
  type VueFirestoreQueryData,
} from 'vuefire'

type TodoData = VueFirestoreQueryData<Todo>[number]

const db = useFirestore()
const todosRef = collection(db, 'todos')
const filter = ref<'all' | 'open' | 'completed'>('all')
const todos = useCollection<Todo>(() =>
  filter.value === 'all'
    ? todosRef
    : query(todosRef, where('finished', '==', filter.value === 'completed'))
)

const newTodoText = ref('')

function addTodo() {
  if (newTodoText.value) {
    addDoc(todosRef, {
      text: newTodoText.value,
      finished: false,
      created: serverTimestamp(),
    })
    newTodoText.value = ''
  }
}

function updateTodo(id: TodoData['id'], newTodo: Todo) {
  // NOTE: the copy shouldn't be necessary...
  updateDoc(doc(todosRef, id), { ...newTodo })
}

function removeTodo(id: TodoData['id']) {
  deleteDoc(doc(db, 'todos', id))
}
</script>

<template>
  <label>
    Show
    <select v-model="filter">
      <option value="all">All todos</option>
      <option value="open">Open</option>
      <option value="completed">Completed</option>
    </select>
  </label>
  <form @submit.prevent="addTodo">
    <input v-model.trim="newTodoText" placeholder="Add new todo" />
    <button>Add Todo</button>
  </form>
  <ul>
    <TodoItem
      v-for="todo in todos"
      :key="todo.id"
      :todo="todo"
      @remove="removeTodo"
      @update:todo="updateTodo"
    />
  </ul>
</template>
