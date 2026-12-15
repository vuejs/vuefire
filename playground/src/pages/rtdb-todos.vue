<script setup lang="ts">
import {
  equalTo,
  orderByChild,
  push,
  query,
  remove,
  ref as dbRef,
  serverTimestamp,
  update,
} from 'firebase/database'
import { ref } from 'vue'
import { useDatabase, useDatabaseList } from 'vuefire'

interface Todo {
  created: number
  finished: boolean
  text: string
}

const db = useDatabase()
const todosRef = dbRef(db, 'todos')
const filter = ref<'all' | 'open' | 'completed'>('all')
const todos = useDatabaseList<Todo>(() =>
  filter.value === 'all'
    ? todosRef
    : query(
        todosRef,
        orderByChild('finished'),
        equalTo(filter.value === 'completed')
      )
)

const newTodoText = ref('')

function addTodo() {
  if (newTodoText.value) {
    push(todosRef, {
      text: newTodoText.value,
      finished: false,
      created: serverTimestamp(),
    })
    newTodoText.value = ''
  }
}

function setFinished(id: string, finished: boolean) {
  return update(dbRef(db, 'todos/' + id), { finished })
}

function updateTodoText(id: string, event: Event) {
  if (event.target instanceof HTMLInputElement) {
    return update(dbRef(db, 'todos/' + id), { text: event.target.value })
  }
}

function removeTodo(id: string) {
  return remove(dbRef(db, 'todos/' + id))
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
    <li v-for="todo in todos" :key="todo.id">
      <input
        type="checkbox"
        :checked="todo.finished"
        :aria-label="'Completed: ' + todo.text"
        @change="setFinished(todo.id, !todo.finished)"
      />
      <input :value="todo.text" @input="updateTodoText(todo.id, $event)" />
      <button @click="removeTodo(todo.id)">X</button>
    </li>
  </ul>
</template>
