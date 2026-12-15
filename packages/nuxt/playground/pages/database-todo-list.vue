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
import { type Todo } from '~/components/TodoItem.vue'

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

function updateTodo(id: string, newTodo: Todo) {
  update(dbRef(db, 'todos/' + id), newTodo)
}

function removeTodo(id: string) {
  remove(dbRef(db, 'todos/' + id))
}
</script>

<template>
  <div>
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
        @delete="removeTodo"
        @update:todo="updateTodo"
      />
    </ul>
  </div>
</template>
